const rsa = { name: 'RSA-OAEP', hash: 'SHA-256' };
export async function openMailbox() {
  const pair = await crypto.subtle.generateKey({
    ...rsa, modulusLength: 2048, publicExponent: new Uint8Array([1,0,1]),
  }, false, ['encrypt','decrypt']);
  return { privateKey: pair.privateKey, address: await crypto.subtle.exportKey('jwk', pair.publicKey) };
}
export async function seal(address, text, context) {
  const key = await crypto.subtle.importKey('jwk', address, rsa, false, ['encrypt']);
  const bytes = await crypto.subtle.encrypt({ name: rsa.name, label: new TextEncoder().encode(context) },
    key, new TextEncoder().encode(text));
  return btoa(String.fromCharCode(...new Uint8Array(bytes)));
}
export async function readLetter(key, cipher, context) {
  const message = await crypto.subtle.decrypt({ name: rsa.name, label: new TextEncoder().encode(context) },
    key, Uint8Array.from(atob(cipher), c => c.charCodeAt(0)));
  return new TextDecoder().decode(message);
}
export function blindRoll() {
  const byte = new Uint8Array(1);
  do { crypto.getRandomValues(byte); } while (byte[0] >= 240);
  return 1 + byte[0] % 20;
}
