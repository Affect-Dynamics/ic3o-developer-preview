import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {audit,readZip} from '../tools/release/audit.mjs';

function fixture(t){
    const root=fs.mkdtempSync(path.join(os.tmpdir(),'ic3o-audit-'));
    t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
    const git=(...args)=>execFileSync('git',args,{cwd:root,stdio:['ignore','pipe','pipe']}).toString().trim();
    const write=(file,body)=>{const p=path.join(root,file);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,body);};
    git('init');git('config','user.name','Audit fixture');git('config','user.email','audit@example.invalid');
    for(const name of ['AUTHORS.md','CONTRIBUTING.md','DCO','GOVERNANCE.md','OPEN_SOURCE_CHARTER.md'])write(name,'Fixture');
    write('LICENSE','Apache License\nVersion 2.0, January 2004');
    write('NOTICE','Affect Dynamics');
    write('CITATION.cff','cff-version: 1.2.0\nauthors:\n - name: Affect Dynamics\nlicense: Apache-2.0\n');
    write('package.json',JSON.stringify({name:'ic3o',version:'0.9.0',license:'Apache-2.0'}));
    write('package-lock.json',JSON.stringify({lockfileVersion:3,packages:{'':{version:'0.9.0',license:'Apache-2.0'}}}));
    write('.gitattributes','/public/docs/book export-ignore\n');
    write('public/docs/book/index.html','Book with separately reviewed rights');
    write('diagram.svg','<svg/>');
    const commit=()=>{git('add','.');git('commit','-m','fixture');return git('rev-parse','HEAD');};
    commit();return {root,write,commit,git};
}

test('audit binds committed archive and ignores dirty worktree',t=>{
    const f=fixture(t),a=audit(f.root);
    assert.equal(a.readiness,'REVIEW_REQUIRED');assert.ok(a.excluded.includes('public/docs/book/index.html'));
    assert.ok(a.assets.includes('diagram.svg'));assert.ok(!a.inventory.some(x=>x.path.startsWith('public/docs/book/')));
    f.write('NOTICE','changed only in worktree');
    const b=audit(f.root);
    assert.equal(a.scopeSha256,b.scopeSha256);assert.equal(a.revision,b.revision);
});
test('manual approval is bound to commit and scope',t=>{
    const f=fixture(t),a=audit(f.root),r=a.reviewTemplate;
    r.reviewer='Fixture reviewer';r.reviewedAt='2026-01-01T00:00:00Z';
    for(const v of Object.values(r.checks)){v.decision='approved';v.evidence='Fixture evidence';}
    assert.equal(audit(f.root,{review:r}).readiness,'READY_FOR_MAINTAINER_RELEASE_DECISION');
    f.write('new.txt','changed');f.commit();
    assert.equal(audit(f.root,{review:r}).readiness,'REVIEW_REQUIRED');
});
test('secret candidate blocks release even with approval; report omits value',t=>{
    const f=fixture(t),token='ghp_'+'z'.repeat(36);
    f.write('config.txt',token);f.commit();
    const a=audit(f.root);assert.equal(a.readiness,'BLOCKED');
    assert.ok(a.findings.some(x=>x.path==='config.txt'&&x.rule==='github-token'));
    assert.ok(!JSON.stringify(a).includes(token));
});
test('missing notice and accidental book inclusion block',t=>{
    const f=fixture(t);fs.unlinkSync(path.join(f.root,'NOTICE'));f.write('.gitattributes','\n');f.commit();
    const a=audit(f.root);assert.equal(a.readiness,'BLOCKED');
    for(const id of ['required-files','book-exclusion'])assert.equal(a.checks.find(x=>x.id===id).status,'FAIL');
});
test('nested manifests and dependencies trigger review',t=>{
    const f=fixture(t);f.write('plugins/example/package.json','{}');f.commit();
    const a=audit(f.root);assert.equal(a.checks.find(x=>x.id==='dependency-inventory').status,'REVIEW');
});
test('invalid archives fail closed',()=>assert.throws(()=>readZip(Buffer.from('no archive')),/Invalid archive/));
