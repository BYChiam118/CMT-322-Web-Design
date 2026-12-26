const crypto = require('crypto');

// No 0/O or 1/I/L, so a code is easy to read out. 31^6 is about 887 million codes.
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

function newTicketId() {
  let code = '';
  for (let i = 0; i < 6; i++) code += ALPHABET[crypto.randomInt(ALPHABET.length)];
  return 'MUT-' + code;
}

module.exports = { newTicketId };
