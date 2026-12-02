const assert = require('node:assert/strict');
async function testAccount(server) {
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/auth/register`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'test_admin', password: 'test-password-123' })
  });
  assert.equal(response.status, 201);
  return response.headers.get('set-cookie').split(';')[0];
}
module.exports = { testAccount };
