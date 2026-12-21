const net = require('net');

// Node gives up on each address of a host after 250 ms. A connection to another continent takes about that long,
// so storage failed at random. Slower than needed only when an address does not answer at all.
net.setDefaultAutoSelectFamilyAttemptTimeout(1000);
