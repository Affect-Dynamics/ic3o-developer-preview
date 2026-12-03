import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {inflateRawSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';

const LIMIT=128*1024*1024;
const git=(root,args)=>execFileSync('git',args,{cwd:root,maxBuffer:LIMIT,stdio:['ignore','pipe','pipe']});
const hash=body=>createHash('sha256').update(body).digest('hex');
const sort=(a,b)=>a.path<b.path?-1:a.path>b.path?1:0;
const humanChecks=['contributor-rights','asset-and-documentation-rights','third-party-licenses','confidentiality-and-proprietary-ip','patent-disclosure','archive-scope'];
const required=['LICENSE','NOTICE','CITATION.cff','AUTHORS.md','CONTRIBUTING.md','DCO','GOVERNANCE.md','OPEN_SOURCE_CHARTER.md','package.json','package-lock.json'];
const book='public/docs/book/';
const media=/\.(?:png|jpe?g|webp|svg|gif|ico|avif|pdf|woff2?|ttf|otf|mp3|wav|ogg|mp4|zip|tgz|gz|wasm|bin|db|sqlite3?)$/i;
const otherManifest=/(?:^|\/)(?:package\.json|package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|requirements[^/]*\.txt|pyproject\.toml|Cargo\.toml|Cargo\.lock|go\.mod|go\.sum|Gemfile(?:\.lock)?|composer\.(?:json|lock)|pom\.xml|Dockerfile[^/]*)$/i;
const secretPath=/(?:^|\/)(?:\.env(?:\..+)?|id_(?:rsa|ed25519|ecdsa|dsa)|credentials\.json|[^/]+\.(?:p12|pfx|key))$/i;
const secretRules=[
    ['private-key',/-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----/],
    ['github-token',/\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{40,})\b/],
    ['aws-access-key',/\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/],
    ['api-token',/\bsk-(?:proj-|ant-api\d+-)?[A-Za-z0-9_-]{32,}\b/],
    ['slack-token',/\bxox[baprs]-[A-Za-z0-9-]{20,}\b/],
    ['credential-assignment',/\b(?:api[_-]?key|client[_-]?secret|access[_-]?token|password)\s*[:=]\s*["'][A-Za-z0-9_+/=-]{24,}["']/i]
];

// Read the actual Git-generated ZIP. Fail closed on unsupported formats;
// no extraction, filesystem traversal, or third-party npm dependencies.
export function readZip(zip){
    let end=-1;
    for(let i=zip.length-22;i>=Math.max(0,zip.length-65557);i--){
        if(zip.readUInt32LE(i)===0x06054b50&&i+22+zip.readUInt16LE(i+20)===zip.length){end=i;break;}
    }
    if(end<0)throw Error('Invalid archive: missing ZIP directory');
    const count=zip.readUInt16LE(end+10),size=zip.readUInt32LE(end+12),offset=zip.readUInt32LE(end+16);
    if(zip.readUInt16LE(end+4)||zip.readUInt16LE(end+6)||zip.readUInt16LE(end+8)!==count||count===65535||offset+size!==end)throw Error('Unsupported ZIP layout');
    const files=new Map();let pos=offset,total=0;
    for(let i=0;i<count;i++){
        if(pos+46>end||zip.readUInt32LE(pos)!==0x02014b50)throw Error('Invalid ZIP entry');
        const flags=zip.readUInt16LE(pos+8),method=zip.readUInt16LE(pos+10),compressed=zip.readUInt32LE(pos+20),length=zip.readUInt32LE(pos+24);
        const nameLen=zip.readUInt16LE(pos+28),extra=zip.readUInt16LE(pos+30),comment=zip.readUInt16LE(pos+32),local=zip.readUInt32LE(pos+42);
        if(pos+46+nameLen+extra+comment>end)throw Error('Truncated ZIP entry');
        const name=zip.toString('utf8',pos+46,pos+46+nameLen);
        pos+=46+nameLen+extra+comment;
        if(name.endsWith('/'))continue;
        if(!name||name.includes('\\')||name.startsWith('/')||name.split('/').some(s=>s==='..'||s==='.')||files.has(name)||flags&1||local+30>offset||zip.readUInt32LE(local)!==0x04034b50)throw Error('Unsafe or unsupported ZIP entry');
        const start=local+30+zip.readUInt16LE(local+26)+zip.readUInt16LE(local+28);
        total+=length;
        if(start+compressed>offset||total>LIMIT)throw Error('Archive exceeds scan limits');
        const chunk=zip.subarray(start,start+compressed);
        const body=method===0?chunk:method===8?inflateRawSync(chunk,{maxOutputLength:Math.max(1,length)}):null;
        if(!body||body.length!==length)throw Error('Unsupported or invalid ZIP compression');
        files.set(name,body);
    }
    if(pos!==end)throw Error('ZIP directory size mismatch');
    return files;
}

function checkReview(review,revision,scope){
    if(!review||review.schemaVersion!==1||review.revision!==revision||review.scopeSha256!==scope||
        typeof review.reviewer!=='string'||!review.reviewer.trim()||!Number.isFinite(Date.parse(review.reviewedAt)))return false;
    return humanChecks.every(id=>review.checks?.[id]?.decision==='approved'&&typeof review.checks[id].evidence==='string'&&review.checks[id].evidence.trim().length>0);
}

export function audit(root,{ref='HEAD',review=null}={}){
    const revision=git(root,['rev-parse','--verify','--end-of-options',ref+'^{commit}']).toString().trim();
    if(!/^[a-f0-9]{40,64}$/.test(revision))throw Error('Invalid resolved revision');
    const tracked=git(root,['ls-tree','-r','-z',revision]).toString().split('\0').filter(Boolean).map(line=>{
        const tab=line.indexOf('\t'),[mode,type,object]=line.slice(0,tab).split(' ');
        return {path:line.slice(tab+1),mode,type,object};
    });
    const archive=git(root,['archive','--format=zip',revision]);
    const files=readZip(archive);
    const inventory=[...files].map(([path,body])=>({path,bytes:body.length,sha256:hash(body)})).sort(sort);
    const excluded=tracked.filter(x=>!files.has(x.path)).map(x=>x.path).sort();
    const scopeSha256=hash(JSON.stringify({inventory,excluded}));
    const checks=[],assets=[],dependencies=[],findings=[];
    const add=(id,status,detail)=>checks.push({id,status,detail});
    const read=name=>files.get(name)?.toString('utf8')||'';
    const missing=required.filter(name=>!read(name).trim());
    add('required-files',missing.length?'FAIL':'PASS',missing.length?'Missing or empty: '+missing.join(', '):'License, notice, citation, attribution and governance present in archive');
    add('license',/Apache License\s+Version 2\.0, January 2004/.test(read('LICENSE'))&&/Affect Dynamics/.test(read('NOTICE'))?'PASS':'FAIL','Expected license and attribution markers (not a legal validity check)');
    add('citation',/^cff-version:\s*1\.2\.0\s*$/m.test(read('CITATION.cff'))&&/^authors:\s*$/m.test(read('CITATION.cff'))&&/^license:\s*Apache-2\.0\s*$/m.test(read('CITATION.cff'))?'PASS':'FAIL','Basic citation markers; not full CFF schema validation');
    let pkg,lock;
    try{pkg=JSON.parse(read('package.json'));lock=JSON.parse(read('package-lock.json'));}catch{}
    const manifestOk=pkg?.name==='ic3o'&&pkg.license==='Apache-2.0'&&typeof pkg.version==='string'&&lock?.lockfileVersion>=2&&lock?.packages?.['']?.version===pkg.version&&lock?.packages?.['']?.license===pkg.license;
    add('package-metadata',manifestOk?'PASS':'FAIL','Root package and lockfile identity, version and license');
    for(const [file,body] of files){
        if(otherManifest.test(file))dependencies.push(file);
        const binary=body.includes(0),str=binary?'':body.toString('utf8');
        if(binary||media.test(file)||/data:(?:image|audio|video|font)\//i.test(str)||/<(?:img|script|link)\b[^>]*(?:src|href)=["']https?:\/\//i.test(str))assets.push(file);
        if(secretPath.test(file)&&!/(?:^|\/)\.env\.example$/i.test(file))findings.push({path:file,rule:'sensitive-filename'});
        for(const [rule,pattern] of secretRules)if(pattern.test(str))findings.push({path:file,rule});
    }
    const special=tracked.filter(x=>x.mode==='120000'||x.mode==='160000').map(x=>x.path);
    const unknown=[...files.keys()].filter(name=>!tracked.some(x=>x.path===name));
    add('archive-integrity',special.length||unknown.length?'FAIL':'PASS',special.length||unknown.length?'Review unsupported links, submodules or unmatched entries: '+[...special,...unknown].join(', '):'Archived paths match tracked regular files');
    const bookIncluded=[...files.keys()].some(name=>name.startsWith(book));
    add('book-exclusion',bookIncluded?'FAIL':'PASS',bookIncluded?'Book material is in the software archive':'Book excluded from software archive; not a rights clearance for its separate publication');
    const declared=['dependencies','devDependencies','optionalDependencies','peerDependencies'].flatMap(k=>Object.keys(pkg?.[k]||{}));
    const locked=Object.entries(lock?.packages||{}).filter(([name])=>name).map(([name,value])=>({path:name,license:value.license||null}));
    const nested=dependencies.filter(name=>!['package.json','package-lock.json'].includes(name));
    add('dependency-inventory',declared.length||locked.length||nested.length?'REVIEW':'PASS',declared.length||locked.length||nested.length?'Dependency or manifest inventory requires license review':'No root npm dependencies or additional recognized manifests found');
    add('asset-inventory',assets.length?'REVIEW':'PASS',assets.length+' candidate asset files; manual rights review remains required');
    add('secret-patterns',findings.length?'FAIL':'PASS',findings.length+' possible findings; no secret values printed. Heuristic scan only.');
    const approved=checkReview(review,revision,scopeSha256);
    add('human-review',approved?'PASS':'REVIEW',approved?'Commit- and scope-matched reviewer attestation supplied (not authenticated)':'Independent rights, confidentiality, patent and scope review required');
    const failed=checks.some(c=>c.status==='FAIL');
    const readiness=failed?'BLOCKED':approved?'READY_FOR_MAINTAINER_RELEASE_DECISION':'REVIEW_REQUIRED';
    const reviewTemplate={schemaVersion:1,revision,scopeSha256,reviewer:'',reviewedAt:'',checks:Object.fromEntries(humanChecks.map(id=>[id,{decision:'pending',evidence:''}]))};
    return {schemaVersion:1,revision,version:pkg?.version||null,archiveSha256:hash(archive),scopeSha256,readiness,checks,inventory,excluded,assets,dependencies:{manifests:dependencies,declared:[...new Set(declared)].sort(),locked},findings,review:approved?review:null,reviewTemplate,limitations:['Scans the local Git-generated ZIP at the resolved commit, not history, external URLs, release attachments or other repositories.','Pattern scanning does not prove absence of secrets, third-party code, or proprietary IP.','Manual review metadata is an attestation, not authenticated legal approval. Compare the actual published archive and check all excluded material separately.']};
}

function main(args){
    let ref='HEAD',reportPath,reviewPath,strict=false,json=false;
    for(let i=0;i<args.length;i++){
        const arg=args[i];
        if(arg==='--require-review')strict=true;
        else if(arg==='--json')json=true;
        else if(['--ref','--report','--review'].includes(arg)){
            const value=args[++i];if(!value||value.startsWith('--'))throw Error('Missing value for '+arg);
            if(arg==='--ref')ref=value;else if(arg==='--report')reportPath=value;else reviewPath=value;
        }else throw Error('Unknown argument: '+arg);
    }
    const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
    const review=reviewPath?JSON.parse(fs.readFileSync(reviewPath,'utf8')):null;
    const result=audit(root,{ref,review});
    const output=JSON.stringify(result,null,2)+'\n';
    if(reportPath)fs.writeFileSync(reportPath,output,{flag:'wx'});
    if(json)process.stdout.write(output);
    else{
        console.log('ic3o / Release readiness audit\nRevision: '+result.revision);
        for(const c of result.checks)console.log(c.status.padEnd(7)+' '+c.id+'  '+c.detail);
        for(const f of result.findings)console.log('  '+JSON.stringify(f.path)+' ['+f.rule+']');
        console.log('Archive: '+result.inventory.length+' files; '+result.excluded.length+' excluded');
        console.log('Release status: '+result.readiness);
        if(reportPath)console.log('Report: '+reportPath);
    }
    process.exitCode=result.readiness==='BLOCKED'?1:strict&&result.readiness==='REVIEW_REQUIRED'?2:0;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
    try{main(process.argv.slice(2));}catch(e){console.error('Release audit failed: '+e.message.split('\n')[0]);process.exitCode=1;}
}
