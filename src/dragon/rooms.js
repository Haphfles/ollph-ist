// Where the rooms are: the ones for flying with others, and the ones that join a phone to the computer it steers.
// The address of the rooms on the internet. Games opened from this computer or this Wi-Fi use the rooms in the local server instead.
const HOME = 'wss://ollpheist-online.rafael19ferla.workers.dev';
export const here = location.protocol === 'http:' && /^(localhost|127\.0\.0\.1|10\.[\d.]+|192\.168\.[\d.]+|172\.(1[6-9]|2\d|3[01])\.[\d.]+|[\w-]+\.local)$/.test(location.hostname);
export const SERVER = here ? `ws://${location.host}` : HOME, FORMAT = 1;
export const code = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), v => 'abcdefghjkmnpqrstuvwxyz23456789'[v % 31]).join('');
