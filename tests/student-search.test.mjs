import test from 'node:test';
import assert from 'node:assert/strict';
import {studentCodeForSearch, studentMatches} from '../src/lib/student-policy.mjs';
import {indexStudent,suggestions,rosterMatches} from '../src/lib/pos.mjs';

const roster = [
 {student_name:'Karim', student_code:'ST-0010',roll:1},
 {student_name:'Rahim', student_code:'ST-0001',roll:17},
 {student_name:'Rafi', student_code:'ST-0101',roll:10},
];
const indexed=roster.map(indexStudent);
test('numeric aliases target the same ID even when another student has roll 1',()=>{
 for(const q of ['1','01','0001','০০০১','১','০1','ST-0001',' st 01 ','st১']){
  assert.equal(studentCodeForSearch(q),'ST-0001');
  assert.deepEqual(roster.filter(row=>studentMatches(row,q)),[roster[1]]);
  assert.ok(studentMatches({student_id:'ST-0001'},q));
  assert.equal(suggestions(indexed,q)[0].student_code,'ST-0001');
 }
 assert.ok(suggestions(indexed,'1').some(s=>s.roll===1));
});
test('names, partial prefix and larger numbers stay searchable',()=>{
 assert.equal(studentCodeForSearch('০০১০০০০'),'ST-10000');
 assert.equal(studentCodeForSearch('10'),'ST-0010');
 for(const q of ['','ST','0','1.0','-1','1e2','Karim'])assert.equal(studentCodeForSearch(q),null);
 assert.equal(roster.filter(s=>studentMatches(s,'rah')).length,1);
 assert.ok(studentMatches(roster[0],'ST-00'));
 assert.ok(studentMatches({name:'রহিম'},'রহি'));
});

test('autocomplete and filtered rosters agree for phonetic names, roll and exact selection',()=>{
 const row={student_name:'রহিম',student_code:'ST-0012',roll:3}
 for(const text of ['র','R','Rahim','Rohim','৩','03','ST-0012']){
  assert.ok(rosterMatches(row,text),text)
 }
 assert.equal(rosterMatches(row,'ST-0003'),false)
 assert.ok(rosterMatches({name:'Rahim',student_id:'ST-0004'},'রহিম'))
})
