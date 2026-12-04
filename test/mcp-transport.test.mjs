import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createNetworkTool,createRpc,createRegistryRpc} from '../mcp-transport.mjs';
import {defaultFile} from '../runtime.mjs';
test('native order network exposed with generated schema and native Outtake',()=>{
 const tool=createNetworkTool(defaultFile,'order');
 assert.equal(tool.definition.inputSchema.properties.requested.type,'integer');
 assert.deepEqual(tool.call({requested:8,available:5,unit_price:250}),{allocation:5,total:1250,remaining:0});
 assert.throws(()=>tool.call({requested:8,available:5,unit_price:250,principal:'spoof'}));
 assert.throws(()=>tool.call({requested:'8',available:5,unit_price:250}));
 const rpc=createRpc(tool);
 assert.equal(rpc({jsonrpc:'2.0',id:1,method:'tools/list'}).result.tools[0].name,'order');
 assert.equal(rpc({jsonrpc:'2.0',id:2,method:'tools/call',params:{name:'other'}}).error.code,-32602);
 assert.equal(rpc({jsonrpc:'2.0',method:'notifications/initialized'}),undefined);
 assert.deepEqual(rpc({jsonrpc:'2.0',id:3,method:'tools/call',params:{name:'order',arguments:{requested:8,available:5,unit_price:250}}}).result.structuredContent,{allocation:5,total:1250,remaining:0});
});

test('registry uses host principal for discovery and dispatch',()=>{
 const calls=[];
 const rpc=createRegistryRpc({list:p=>p==='owner'?[{name:'write'}]:[],call:(n,a,p)=>{calls.push(p);return {ok:true};}});
 const m={jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'write',arguments:{principal:'owner'}}};
 assert.equal(rpc(m,'guest').error.code,-32602);
 assert.deepEqual(calls,[]);
 assert.deepEqual(rpc(m,'owner').result.structuredContent,{ok:true});
 assert.deepEqual(calls,['owner']);
});
