import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
const root=new URL('../',import.meta.url),hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const approval=JSON.parse(await fs.readFile(new URL('APPROVED-STATIC-HASHES.json',root)));
for(const [path,expected] of Object.entries(approval)){const bytes=await fs.readFile(new URL(path,root));assert.equal(hash(bytes),expected,path);}
const html=await fs.readFile(new URL('dist/index.html',root),'utf8');assert.ok(html.includes('src="app.mjs"'));assert.ok(html.includes('href="styles.css"'));
const wasm=await fs.readFile(new URL('dist/vendor/highs.wasm',root));assert.deepEqual([...wasm.slice(0,4)],[0,97,115,109]);
const license=await fs.readFile(new URL('dist/vendor/LICENSE',root),'utf8');assert.match(license,/MIT License/);
const teams=JSON.parse(await fs.readFile(new URL('dist/data/teams.json',root)));assert.equal(teams.length,10);assert.ok(teams.every(t=>t.club_source_url&&t.coordinate_record_url));
const staticDirectory='dist';
console.log(JSON.stringify({approved_static_files_unchanged:Object.keys(approval).length,wasm_header_valid:true,license_retained:true,source_links_retained:true,static_directory:staticDirectory}));
