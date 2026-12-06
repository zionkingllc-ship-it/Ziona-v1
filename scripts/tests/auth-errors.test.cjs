const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const m={exports:{}};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('utils/authError.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{module:m,exports:m.exports});
const message=m.exports.getAuthErrorMessage;
test('structured auth errors have specific user guidance',()=>{
 for(const [code,expected] of [['INVALID_CREDENTIALS','email or password'],['ACCOUNT_SUSPENDED','suspended'],['EMAIL_ALREADY_REGISTERED','already registered'],['USERNAME_TAKEN','taken'],['OTP_EXPIRED','expired'],['NETWORK_ERROR','internet'],['TIMEOUT','too long']]) assert.ok(message({code}).includes(expected),code);
});
test('nested server codes and HTTP failures are understood',()=>{
 assert.ok(message({response:{status:400,data:{errorCode:'INVALID_OTP'}}}).includes('code is incorrect'));
 assert.ok(message({status:429}).includes('Too many'));
 assert.ok(message({status:503}).includes('service'));
});
test('unknown backend or exception text is never displayed',()=>{
 for(const error of [new Error('SQL secret detail'),{message:'Request failed',status:400},{response:{status:500,data:{message:'Traceback private data'}}},null]) {
  assert.ok(!/SQL|secret|Request failed|Traceback|private data/.test(message(error)));
 }
});
