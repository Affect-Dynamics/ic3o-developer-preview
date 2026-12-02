import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const cli=fileURLToPath(new URL('../cli.mjs',import.meta.url));
const order=fileURLToPath(new URL('../projects/order',import.meta.url));
const run=requested=>spawnSync(process.execPath,[cli,'run',order,'requested='+requested,'available=50','unit_price=1'],{encoding:'utf8'});

test('cli run rejects blank values, a leading plus and non-decimal literals for integer fields',()=>{
    for(const value of ['',' ','0x10','0b11','0o7','+8','1.5','abc']){
        const r=run(value);
        assert.equal(r.status,1,JSON.stringify(value));
        assert.match(r.stderr,/Intake\.requested: expected integer/,JSON.stringify(value));
    }
});

test('cli run accepts decimal literals, with surrounding whitespace, for integer fields, as JSON does',()=>{
    for(const [value,allocation] of [['8',8],[' 8',8],['1e1',10],['0',0]]){
        const r=run(value);
        assert.equal(r.status,0,r.stderr);
        assert.equal(JSON.parse(r.stdout).output.allocation,allocation,value);
    }
});
