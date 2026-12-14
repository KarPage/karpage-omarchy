// OmaKarDeck 0.6.6 · Bitcoin halving countdown (pure math, no DOM), shared by the chart's BTC row and the market tape.
// Epochs are 210,000 blocks; the subsidy starts at 50 BTC and halves each epoch. It is paid in satoshis, so it reaches 0 after the 33rd halving
// (the 33rd halving takes 1 satoshi to 0; the last halving with a non-zero subsidy is the 32nd). Block time is taken as 10 minutes.
export const EPOCH = 210000, BLOCK_MS = 600000, LAST = 33;
const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const sats = n => Math.floor(5e9 / 2 ** n);                       // subsidy in satoshis after n halvings
const btc = v => (v / 1e8).toLocaleString('en-US', { maximumFractionDigits: 8 });
export const blocksTo = (h, n) => n * EPOCH - h;
export const etaOf = (h, n, now = Date.now()) => now + blocksTo(h, n) * BLOCK_MS;
export const my = t => MON[new Date(t).getUTCMonth()] + ' ' + new Date(t).getUTCFullYear();
export const daysTo = (h, n) => Math.round(blocksTo(h, n) * BLOCK_MS / 86400000);

// everything from the live block height: next halving height / index / blocks left / days / date, subsidy before -> after, epochs left, the next three dates + subsidies, the last halving
export function halving(height, now = Date.now()) {
  const h = Math.floor(height); if (!(h > 0)) return null;
  const next = Math.ceil((h + 1) / EPOCH) * EPOCH, idx = next / EPOCH;
  const three = [0, 1, 2].map(i => idx + i).filter(n => n <= LAST);
  return {
    next, idx, left: next - h, days: daysTo(h, idx), date: my(etaOf(h, idx, now)),
    from: btc(sats(idx - 1)), to: btc(sats(idx)),
    remaining: Math.max(0, LAST - idx + 1), last: my(etaOf(h, LAST, now)),
    dates: three.map(n => '~' + my(etaOf(h, n, now)).replace(/^(\w+) /, '$1 ')),
    subsidies: three.map(n => btc(sats(n))),
  };
}
