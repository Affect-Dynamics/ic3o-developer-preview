import * as runtime from './runtime.mjs';
import {createServer} from 'node:http';
import {createInterface} from 'node:readline';
import {timingSafeEqual} from 'node:crypto';

function assertPure(n){
 if(n.sidechains?.length)throw Error('MCP transport does not expose sidechains');
 for(const s of n.steps){
  if(s.effect||s.native==='storage_put_text')throw Error('MCP transport requires a pure network');
  if(s.child)assertPure(s.child);
 }
}
export function createNetworkTool(file,name){
 const n=runtime.load(file);
 assertPure(n);
 if(!/^[A-Za-z0-9_-]{1,64}$/.test(name))throw Error('Invalid tool name');
 const types={text:'string',integer:'integer',number:'number',boolean:'boolean'};
 const properties=Object.fromEntries(Object.entries(n.inputs).map(([k,t])=>{
  if(!Object.hasOwn(types,t))throw Error('Unsupported intake type');
  return [k,{type:types[t]}];
 }));
 const inputSchema={type:'object',properties,required:Object.keys(properties),additionalProperties:false};
 return {definition:{name,description:n.name,inputSchema,annotations:{readOnlyHint:true}},call(args){
  if(!args||typeof args!=='object'||Array.isArray(args)||Object.keys(args).length!==Object.keys(properties).length||Object.keys(properties).some(k=>!Object.hasOwn(args,k)))throw Error('Invalid intake fields');
  return runtime.run(n,args).output;
 }};
}
// Host supplies a trusted registry and authenticated context; clients cannot select paths.
export function createRegistryRpc(registry,{serverInfo={name:'ic3o-mcp',version:'0.1.0'},instructions}={}){
 if(typeof registry.list!=='function'||typeof registry.call!=='function')throw Error('Invalid registry');
 return (m,principal)=>{
  const id=m?.id??null;
  const error=(code,message)=>({jsonrpc:'2.0',id,error:{code,message}});
  if(!m||m.jsonrpc!=='2.0'||typeof m.method!=='string'||Array.isArray(m))return error(-32600,'Invalid request');
  if(!Object.hasOwn(m,'id'))return undefined;
  let result;
  switch(m.method){
   case 'initialize':result={protocolVersion:['2025-03-26','2025-06-18','2025-11-25'].includes(m.params?.protocolVersion)?m.params.protocolVersion:'2025-11-25',capabilities:{tools:{}},serverInfo,...(instructions?{instructions}:{})};break;
   case 'ping':result={};break;
   case 'tools/list':result={tools:registry.list(principal)};break;
   case 'tools/call':
    if(!registry.list(principal).some(t=>t.name===m.params?.name))return error(-32602,'Unknown tool');
    try{
     const output=registry.call(m.params.name,m.params.arguments??{},principal);
     result={content:[{type:'text',text:JSON.stringify(output)}],...(output!==null&&typeof output==='object'&&!Array.isArray(output)?{structuredContent:output}:{})};
    }catch(e){result={isError:true,content:[{type:'text',text:e.message}]};}break;
   default:return error(-32601,'Method not found');
  }
  return {jsonrpc:'2.0',id,result};
 };
}
export function createRpc(tool){
 return createRegistryRpc({list:()=>[tool.definition],call:(name,args)=>tool.call(args)});
}
function parse(rpc,text){let m;try{m=JSON.parse(text);}catch{return {jsonrpc:'2.0',id:null,error:{code:-32700,message:'Parse error'}};}return rpc(m);}
export async function serve(file,args){
 const flags={};
 for(let i=0;i<args.length;i+=2){const k=args[i],v=args[i+1];if(!['--transport','--name','--listen','--port'].includes(k)||!v||Object.hasOwn(flags,k))throw Error('Invalid serve option: '+k);flags[k]=v;}
 if(flags['--transport']!=='mcp')throw Error('Use --transport mcp');
 if(!flags['--name'])throw Error('Explicit --name is required');
 const rpc=createRpc(createNetworkTool(file,flags['--name']));
 if(!flags['--listen']){
  if(flags['--port'])throw Error('--port requires --listen');
  for await(const line of createInterface({input:process.stdin,crlfDelay:Infinity})){if(Buffer.byteLength(line)>131072){process.stderr.write('MCP message too large\n');break;}const r=parse(rpc,line);if(r!==undefined)process.stdout.write(JSON.stringify(r)+'\n');}
  return;
 }
 if(flags['--listen']!=='127.0.0.1')throw Error('Preview HTTP transport is loopback-only');
 const port=Number(flags['--port']??8798);
 if(!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid port');
 const token=process.env.IC3O_MCP_TOKEN;
 if(!token||token.length<32)throw Error('Set IC3O_MCP_TOKEN (32+ characters)');
 const expected=Buffer.from('Bearer '+token);
 const server=createServer(async(req,res)=>{
  const send=(status,data)=>{res.writeHead(status,{'content-type':'application/json','cache-control':'no-store'});res.end(data===undefined?undefined:JSON.stringify(data));};
  try{
   if(req.url!=='/mcp')return send(404,{error:'Not found'});
   if(req.headers.origin)return send(403,{error:'Browser origins are not supported'});
   const supplied=Buffer.from(req.headers.authorization??'');
   if(supplied.length!==expected.length||!timingSafeEqual(supplied,expected)){res.setHeader('WWW-Authenticate','Bearer');return send(401,{error:'Unauthorized'});}
   if(req.method!=='POST'){res.setHeader('Allow','POST');return send(405,{error:'POST only'});}
   let size=0;const chunks=[];
   for await(const c of req){size+=c.length;if(size>131072)return send(413,{error:'Too large'});chunks.push(c);}
   const result=parse(rpc,Buffer.concat(chunks).toString('utf8'));
   return send(result===undefined?202:200,result);
  }catch{if(!res.headersSent)send(500,{error:'Internal error'});else res.end();}
 });
 server.requestTimeout=15000;
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});
 process.stderr.write('IC3O MCP listening on http://127.0.0.1:'+port+'/mcp\n');
}
