// OmaKarDeck 0.6.7 (Nik) · world clocks: each non-US clock shows "$1 = <local currency>" with its 1D change.
// Yahoo USDXXX=X via /api/markets (q['FX_XXX'], already "local currency per 1 USD"). Euro-area clocks, incl. Sofia (Bulgaria uses the euro), use USDEUR=X.
export const CUR = {
  EUR: ['Andorra', 'Austria', 'Belgium', 'Bulgaria', 'Croatia', 'Cyprus', 'Estonia', 'Finland', 'France', 'French Guiana', 'Germany', 'Greece', 'Guadeloupe', 'Holy See (Vatican City State)', 'Ireland', 'Italy', 'Latvia', 'Lithuania', 'Luxembourg', 'Malta', 'Martinique', 'Mayotte', 'Monaco', 'Montenegro', 'Netherlands', 'Portugal', 'Réunion', 'Saint Barthélemy', 'Saint Martin (French part)', 'Saint Pierre and Miquelon', 'San Marino', 'Slovakia', 'Slovenia', 'Spain', 'Åland Islands'],
  GBP: ['UK', 'Guernsey', 'Isle of Man', 'Jersey'], GIP: ['Gibraltar'], CHF: ['Switzerland', 'Liechtenstein'],
  DKK: ['Denmark', 'Greenland', 'Faroe Islands'], NOK: ['Norway', 'Svalbard and Jan Mayen'], SEK: ['Sweden'], ISK: ['Iceland'],
  PLN: ['Poland'], CZK: ['Czechia'], HUF: ['Hungary'], RON: ['Romania'], RSD: ['Serbia'], BAM: ['Bosnia and Herzegovina'], MKD: ['North Macedonia'], ALL: ['Albania'], MDL: ['Moldova'], UAH: ['Ukraine'], BYN: ['Belarus'], RUB: ['Russia'], TRY: ['Türkiye'],
  JPY: ['Japan'], CNY: ['China'], HKD: ['Hong Kong'], MOP: ['Macao'], TWD: ['Taiwan'], KRW: ['South Korea'], INR: ['India'], PKR: ['Pakistan'], BDT: ['Bangladesh'], LKR: ['Sri Lanka'], NPR: ['Nepal'], BTN: ['Bhutan'],
  PHP: ['Philippines'], IDR: ['Indonesia'], MYR: ['Malaysia'], SGD: ['Singapore'], BND: ['Brunei'], THB: ['Thailand'], VND: ['Vietnam'], KHR: ['Cambodia'], LAK: ['Laos'], MMK: ['Myanmar'], MNT: ['Mongolia'],
  AUD: ['Australia', 'Christmas Island', 'Cocos (Keeling) Islands', 'Norfolk Island', 'Kiribati', 'Nauru', 'Tuvalu'], NZD: ['New Zealand', 'Cook Islands', 'Niue', 'Tokelau', 'Pitcairn'],
  CAD: ['Canada'], MXN: ['Mexico'], BRL: ['Brazil'], ARS: ['Argentina'], CLP: ['Chile'], COP: ['Colombia'], PEN: ['Peru'], UYU: ['Uruguay'], PYG: ['Paraguay'], BOB: ['Bolivia'], VES: ['Venezuela'],
  ZAR: ['South Africa', 'Lesotho', 'Namibia', 'Eswatini'], EGP: ['Egypt'], MAD: ['Morocco'], TND: ['Tunisia'], DZD: ['Algeria'], NGN: ['Nigeria'], KES: ['Kenya'], GHS: ['Ghana'], ETB: ['Ethiopia'], TZS: ['Tanzania'], UGX: ['Uganda'],
  AED: ['UAE'], SAR: ['Saudi Arabia'], QAR: ['Qatar'], KWD: ['Kuwait'], BHD: ['Bahrain'], OMR: ['Oman'], JOD: ['Jordan'], ILS: ['Israel', 'Palestine'], LBP: ['Lebanon'], IQD: ['Iraq'], IRR: ['Iran'],
  KZT: ['Kazakhstan'], UZS: ['Uzbekistan'], AZN: ['Azerbaijan'], GEL: ['Georgia'], AMD: ['Armenia'], AFN: ['Afghanistan'],
  FJD: ['Fiji'], PGK: ['Papua New Guinea'], MUR: ['Mauritius'], SCR: ['Seychelles'], MVR: ['Maldives'], JMD: ['Jamaica'], TTD: ['Trinidad and Tobago'], BSD: ['Bahamas'], BBD: ['Barbados'], DOP: ['Dominican Republic'], CRC: ['Costa Rica'], GTQ: ['Guatemala'], HNL: ['Honduras'], NIO: ['Nicaragua'], CUP: ['Cuba'], HTG: ['Haiti'],
  XPF: ['French Polynesia', 'New Caledonia', 'Wallis and Futuna'], XOF: ['Benin', 'Burkina Faso', "Côte d'Ivoire", 'Guinea-Bissau', 'Mali', 'Niger', 'Senegal', 'Togo'], XAF: ['Cameroon', 'Central African Republic', 'Chad', 'Congo', 'Equatorial Guinea', 'Gabon'],
};
const USD = ['USA', 'Puerto Rico', 'Guam', 'Virgin Islands, U.S.', 'American Samoa', 'Northern Mariana Islands', 'United States Minor Outlying Islands', 'Ecuador', 'El Salvador', 'Timor-Leste', 'Marshall Islands', 'Micronesia', 'Palau', 'Panama', 'Bonaire, Sint Eustatius and Saba'];
const BY_COUNTRY = {}; for (const [c, list] of Object.entries(CUR)) for (const n of list) BY_COUNTRY[n] = c;
export const currencyOf = (country, tz = '') => USD.includes(country) || (!country && /^(America\/(New_York|Chicago|Denver|Los_Angeles|Phoenix|Anchorage|Detroit|Boise)|Pacific\/Honolulu|America\/Indiana|America\/Kentucky)/.test(tz)) ? null : BY_COUNTRY[country] || null;
const SYM = { EUR: '€', GBP: '£', JPY: '¥', CNY: '¥', INR: '₹', KRW: '₩', PHP: '₱', THB: '฿', ILS: '₪', TRY: '₺', RUB: '₽', UAH: '₴', VND: '₫', NGN: '₦', CHF: 'Fr ', PLN: 'zł ', SEK: 'kr ', NOK: 'kr ', DKK: 'kr ', ISK: 'kr ', CZK: 'Kč ', HUF: 'Ft ', HKD: 'HK$', SGD: 'S$', AUD: 'A$', NZD: 'NZ$', CAD: 'C$', TWD: 'NT$', MXN: 'MX$', BRL: 'R$', ZAR: 'R ' };
export const symOf = c => SYM[c] || c + ' ';
export const fmtRate = v => v >= 1000 ? Math.round(v).toLocaleString('en-US') : v >= 100 ? v.toFixed(2) : v >= 10 ? v.toFixed(3) : v.toFixed(4);
const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'now' : m + 'm ago'; };

// tiles: [{ el, line, cur }] for the non-US clocks; polls every 60 s (proxy quote cache 4 min)
export function startFx(tiles, need = []) {
  if (!tiles.length) return () => {};
  let data = {}, at = 0, timer = 0, stopped = false;
  const paint = () => {
    for (const t of tiles) {
      const q = data['FX_' + t.cur];
      if (!q || !(q.p > 0)) { t.line.hidden = true; continue; }
      const pc = q.pct, dir = pc == null ? 'na' : pc > 0.004 ? 'up' : pc < -0.004 ? 'dn' : 'flat';
      t.line.hidden = false; t.line.dataset.dir = dir;
      t.line.replaceChildren(...[
        Object.assign(document.createElement('span'), { className: 'fx-l', textContent: '$1 = ' }),
        Object.assign(document.createElement('span'), { className: 'fx-r', textContent: symOf(t.cur) + fmtRate(q.p) }),
        ...(dir === 'up' || dir === 'dn' ? [Object.assign(document.createElement('i'), { className: 'fx-tri' })] : []),
        ...(pc == null ? [] : [Object.assign(document.createElement('span'), { className: 'fx-c', textContent: (pc > 0 ? '+' : pc < 0 ? '−' : '') + Math.abs(pc).toFixed(2) + '%' })]),
      ]);
      t.line.title = 'USD/' + t.cur + ' ' + q.p + ' · source Yahoo · fetched ' + ago(at);
    }
  };
  const load = async () => {
    try { const r = await fetch('/api/markets?fx=' + encodeURIComponent(need.join(',')), { cache: 'no-cache', signal: AbortSignal.timeout(10000) }); const j = await r.json(); if (j?.q) { data = j.q; at = Date.now(); paint(); } } catch {}
    if (!stopped) timer = setTimeout(load, 60000);
  };
  load();
  return () => { stopped = true; clearTimeout(timer); };
}
