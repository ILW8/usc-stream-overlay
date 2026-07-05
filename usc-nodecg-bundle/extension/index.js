// NodeCG loads <bundle>/extension; tsc emits the real entry at ./extension/index.js
// because browser_shared imports widen the common source root -- if those imports
// ever disappear, tsc will emit extension/index.js directly and clobber this shim.
module.exports = require('./extension');
