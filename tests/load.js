// ルール層 src/logic.js をそのまま Node で動かす。配布物に同じ文が入っていることは logic.test.js で確かめる
const fs = require('fs'), path = require('path');
module.exports = { GE: require('../src/logic.js'), src: fs.readFileSync(path.join(__dirname, '../src/logic.js'), 'utf8'), html: fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8') };
