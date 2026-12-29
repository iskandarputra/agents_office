// A certificate for one address in your own network, made anew each time the phone page is switched on. It keeps others in the network
// from reading along. No authority knows it, so the phone asks once whether to go on. Node can sign but not write certificates,
// and nothing else should be needed for this, so the few lines of its format are here (X.509 v3, RFC 5280).
import crypto from 'node:crypto';
const len = (n) => (n < 128 ? [n] : n < 256 ? [0x81, n] : [0x82, n >> 8, n & 255]),
  tlv = (tag, ...parts) => {
    const b = Buffer.concat(parts.map((x) => Buffer.from(x)));
    return Buffer.concat([Buffer.from([tag, ...len(b.length)]), b]);
  },
  seq = (...x) => tlv(0x30, ...x),
  oid = (hex) => tlv(0x06, Buffer.from(hex, 'hex')),
  time = (t) => tlv(0x17, new Date(t).toISOString().replace(/^..|[-:T]|\.\d+/g, ''));
const SIGNED = seq(oid('2a8648ce3d040302')), // ecdsa-with-SHA256
  name = (text) => seq(tlv(0x31, seq(oid('550403'), tlv(0x0c, text)))),
  extension = (id, value, critical) => seq(oid(id), ...(critical ? [[0x01, 0x01, 0xff]] : []), tlv(0x04, value));
/** ip: an IPv4 address. Returns { key, cert } as PEM. */
export function certificate(ip, now = Date.now(), days = 7) {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' }),
    serial = crypto.randomBytes(12);
  serial[0] = (serial[0] & 0x7f) | 0x40;
  const who = name('Agent office'),
    body = seq(
      tlv(0xa0, tlv(0x02, [2])),
      tlv(0x02, serial),
      SIGNED,
      who,
      seq(time(now - 864e5), time(now + days * 864e5)),
      who,
      publicKey.export({ type: 'spki', format: 'der' }),
      tlv(0xa3, seq(
        extension('551d11', seq(tlv(0x87, ip.split('.').map(Number)))), // for this address
        extension('551d25', seq(oid('2b06010505070301'))), // only for a server
        extension('551d13', seq(), true), // and not to sign others with
      )),
    ),
    der = seq(body, SIGNED, tlv(0x03, [0], crypto.sign('sha256', body, privateKey)));
  return { key: privateKey.export({ type: 'pkcs8', format: 'pem' }), cert: `-----BEGIN CERTIFICATE-----\n${der.toString('base64').match(/.{1,64}/g).join('\n')}\n-----END CERTIFICATE-----\n` };
}
