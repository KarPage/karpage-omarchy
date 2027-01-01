#!/usr/bin/env python3
"""Build the static pages of apps.karpage.com from site/apps.json.

Writes site/index.html, one site/<slug>.html per app and site/sitemap.xml.
No dependencies beyond Python 3. Run from the repo root: python3 tools/build-site.py
"""
import re
import json
import pathlib
from html import escape

ROOT = pathlib.Path(__file__).resolve().parent.parent / "site"
BASE = "https://apps.karpage.com"
SUBTITLE = "open tools for people who drive computers"
CSP = ("default-src 'self'; img-src 'self'; style-src 'self'; script-src 'self'; "
       "font-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'; frame-src https://karpage.app")
STACK_CSP = ("default-src 'self'; img-src 'self'; media-src 'self'; style-src 'self'; script-src 'self'; "
             "font-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'; frame-src https://karpage.app")
# Showcase /karpage-stack installs the same PWA as /stack. iOS reads these tags, not the manifest, for the home-screen icon and name.
STACK_INSTALL_META = (
    '<meta name="apple-mobile-web-app-capable" content="yes">\n'
    '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">\n'
    '<meta name="apple-mobile-web-app-title" content="KP Stack">\n'
    '<meta name="mobile-web-app-capable" content="yes">\n'
)

KP_D = "M1 4171C0 4170 0 2060 1 2036C9 1872 42 1727 107 1579C117 1556 144 1503 156 1481C235 1339 340 1215 466 1113C584 1017 719 944 864 897C956 867 1055 848 1154 840C1215 835 1289 835 1352 841C1601 861 1838 955 2034 1113C2136 1195 2228 1297 2299 1407C2347 1481 2387 1559 2418 1641C2459 1748 2486 1864 2495 1980C2499 2019 2499 2037 2499 2086C2499 2136 2499 2153 2495 2193C2468 2516 2317 2814 2071 3029C2031 3063 1989 3095 1942 3127C1707 3284 1427 3355 1144 3331C1006 3320 872 3286 745 3230L727 3222 L727 3107C727 3015 727 2993 728 2992C729 2992 737 2996 745 3001C765 3012 812 3035 832 3044C949 3094 1067 3122 1193 3129C1218 3130 1282 3130 1307 3129C1539 3116 1755 3029 1931 2878C2105 2728 2227 2522 2273 2298C2287 2228 2293 2174 2294 2101C2295 2029 2291 1980 2280 1915C2234 1631 2071 1379 1830 1217C1752 1165 1669 1125 1580 1095C1495 1067 1414 1051 1316 1044C1293 1042 1207 1042 1184 1044C1128 1048 1092 1053 1044 1063C910 1089 785 1141 671 1217C572 1283 483 1367 412 1463C329 1574 270 1699 237 1832C223 1888 214 1939 208 2006C207 2024 207 2090 206 3098L206 4172 L103 4172C47 4172 1 4172 1 4171ZM422 4171C422 4170 422 3691 422 3106C423 2113 423 2042 424 2024C427 1990 431 1963 436 1937C463 1785 532 1646 637 1530C661 1503 701 1466 731 1441C851 1345 994 1284 1146 1265C1185 1260 1196 1260 1250 1260C1304 1260 1315 1260 1354 1265C1483 1281 1607 1328 1714 1401C1832 1481 1927 1590 1991 1718C2095 1925 2106 2172 2021 2389C1990 2467 1949 2538 1896 2603C1853 2657 1802 2707 1746 2748C1583 2871 1378 2929 1174 2910C1015 2896 864 2836 740 2738L727 2728 L727 2578C727 2434 727 2429 729 2429C730 2429 732 2432 735 2436C757 2469 796 2514 827 2542C925 2632 1042 2687 1171 2703C1199 2707 1209 2708 1250 2708C1291 2708 1301 2707 1329 2703C1529 2678 1702 2558 1798 2380C1841 2302 1865 2217 1871 2125C1873 2103 1872 2048 1870 2027C1859 1921 1826 1829 1769 1742C1744 1706 1723 1680 1690 1647C1668 1625 1656 1614 1636 1598C1497 1488 1319 1443 1144 1473C952 1506 785 1629 696 1803C660 1873 640 1941 630 2026C629 2041 629 2104 628 3106L628 4172 L525 4172C444 4172 423 4172 422 4171ZM1333 2400L1130 2198 L1130 2300C1130 2356 1130 2409 1129 2419C1127 2447 1123 2465 1111 2488C1089 2532 1048 2565 998 2578C985 2582 970 2584 959 2584L950 2584 L950 2135L951 1686 L953 1674C965 1620 1000 1575 1047 1550C1059 1544 1075 1538 1087 1536C1095 1534 1126 1531 1129 1532C1130 1533 1130 1558 1130 1734L1130 1934 L1268 1793C1366 1693 1408 1650 1414 1645C1420 1640 1428 1636 1438 1631C1456 1622 1466 1618 1483 1614C1494 1612 1496 1612 1516 1612C1535 1612 1540 1612 1548 1614C1576 1620 1601 1631 1630 1651C1644 1660 1646 1663 1645 1664C1645 1666 1294 2026 1269 2051L1254 2067 L1401 2215C1482 2296 1550 2365 1553 2367C1563 2380 1574 2399 1580 2416C1594 2455 1593 2501 1579 2539C1573 2557 1561 2578 1550 2591C1547 2595 1537 2603 1536 2603C1536 2603 1444 2512 1333 2400ZM0 1621C0 1620 0 1255 0 810L0 0 L103 0L206 0 L206 632L206 1262 L196 1276C122 1371 59 1481 13 1598C4 1620 2 1624 0 1621ZM422 1042C422 1041 422 806 422 520L422 0 L525 0L628 0 L628 456L628 911 L610 921C555 951 500 986 447 1026C435 1035 425 1043 424 1043C423 1043 423 1042 422 1042Z"

MARKS = {
    # Kar Page logo: traced 1:1 from the original master file (shape never altered; tint only).
    "kp": '<svg viewBox="0 0 2500 4172" fill="currentColor"><path fill-rule="evenodd" d="%s"/></svg>' % KP_D,
    "raptor": '<svg viewBox="0 0 32 32" fill="currentColor"><path fill-rule="evenodd" d="M16 1.25 17.3 4.6 17.9 8.4 19.3 11.6 30.75 19.6 30.75 22 21.3 21.4 21.9 23.6 27.4 27.6 27.4 29.9 20.4 28.9 18.6 30.75 16 30 13.4 30.75 11.6 28.9 4.6 29.9 4.6 27.6 10.1 23.6 10.7 21.4 1.25 22 1.25 19.6 12.7 11.6 14.1 8.4 14.7 4.6ZM16 5.4 16.75 8 16 11.2 15.25 8Z"/></svg>',
    "car": '<svg viewBox="0 0 32 32" fill="currentColor"><path d="M4.5 19.5c1-3.6 3-5.4 6-5.4h5.6l2.2-3.2h6.4c2 0 3.4 1.3 4 3l.8 2.4v3.2h-1.7a2.7 2.7 0 0 1-5.2 0h-9.6a2.7 2.7 0 0 1-5.2 0H4.5v-2.8z"/></svg>',
    "rain": '<svg viewBox="0 0 32 32" fill="currentColor"><path opacity=".55" d="M3 2h6v12H3zM13 10h6v14h-6zM23 6h6v12h-6z"/><path d="M3 14h6v6H3zM13 24h6v6h-6zM23 18h6v6h-6z"/></svg>',
    "launch": '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square"><rect x="5" y="7" width="22" height="18"/><path d="M5 12.2h22M12 20.2h8M17.2 17.4 20.2 20.2 17.2 23"/></svg>',
    # Top-view rotor: an original drawing for this site.
    # Deck: four square panels on a board (an original drawing for this site).
    "deck": '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square"><rect x="4.5" y="5.5" width="23" height="21"/><path d="M4.5 12.5h23M14.5 12.5v14M14.5 19.5h13"/></svg>',
    # mcholev.com header logo and the mcholev.com/sky mast logo, copied as-is (scaled only).
    "heli": '<svg aria-hidden="true" focusable="false" viewBox="0 0 28 28" fill="none"><path d="M0 0H28V28H0Z" fill="#040e0b"/><path d="M0 0H28V28H0ZM1 1H27V27H1Z" fill="#3fd8a4" fill-rule="evenodd"/><path fill="#3fd8a4" d="M13 2h2v3h-2zM13 23h2v3h-2zM2 13h3v2h-3zM23 13h3v2h-3zM18 2h1v1h-1zM18 25h1v1h-1zM2 18h1v1h-1zM25 18h1v1h-1zM9 2h1v1h-1zM9 25h1v1h-1zM2 9h1v1h-1zM25 9h1v1h-1zM22 2h1v1h-1zM22 25h1v1h-1zM2 22h1v1h-1zM25 22h1v1h-1zM5 2h1v1h-1zM5 25h1v1h-1zM2 5h1v1h-1zM25 5h1v1h-1z"/><g transform="translate(14 14) scale(0.05469)"><g transform="rotate(-38)"><polygon points="50,-20 180,-12 214,6 214,10 210,12 50,20" fill="#3fd8a4"/><polygon points="50,1 180,1.5 212,6 214,10 210,12 50,20" fill="#1c6e56"/><line x1="58" y1="-4" x2="180" y2="-3" stroke="#000" stroke-opacity="0.35" stroke-width="2.4" stroke-linecap="round"/><rect x="36" y="-11" width="22" height="22" rx="3" fill="#3fd8a4"/></g><g transform="rotate(52)"><polygon points="50,-20 180,-12 214,6 214,10 210,12 50,20" fill="#3fd8a4"/><polygon points="50,1 180,1.5 212,6 214,10 210,12 50,20" fill="#1c6e56"/><line x1="58" y1="-4" x2="180" y2="-3" stroke="#000" stroke-opacity="0.35" stroke-width="2.4" stroke-linecap="round"/><rect x="36" y="-11" width="22" height="22" rx="3" fill="#3fd8a4"/></g><g transform="rotate(142)"><polygon points="50,-20 180,-12 214,6 214,10 210,12 50,20" fill="#3fd8a4"/><polygon points="50,1 180,1.5 212,6 214,10 210,12 50,20" fill="#1c6e56"/><line x1="58" y1="-4" x2="180" y2="-3" stroke="#000" stroke-opacity="0.35" stroke-width="2.4" stroke-linecap="round"/><rect x="36" y="-11" width="22" height="22" rx="3" fill="#3fd8a4"/></g><g transform="rotate(232)"><polygon points="50,-20 180,-12 214,6 214,10 210,12 50,20" fill="#3fd8a4"/><polygon points="50,1 180,1.5 212,6 214,10 210,12 50,20" fill="#1c6e56"/><line x1="58" y1="-4" x2="180" y2="-3" stroke="#000" stroke-opacity="0.35" stroke-width="2.4" stroke-linecap="round"/><rect x="36" y="-11" width="22" height="22" rx="3" fill="#3fd8a4"/></g><circle r="46" fill="#040e0b" stroke="#3fd8a4" stroke-width="13"/><circle r="22" fill="#3fd8a4"/><circle r="8" fill="#040e0b"/></g></svg>',
    "sky": '<svg aria-hidden="true" focusable="false" viewBox="0 0 46 46" fill="none"><path d="M0 0H46V46H0Z" fill="#040e0b"/><path d="M0 0H46V46H0ZM1.64 1.64H44.36V44.36H1.64Z" fill="#3fd8a4" fill-rule="evenodd"/><path fill="#3fd8a4" d="M22 2.64h1.64v3h-1.64zM22 40.36h1.64v3h-1.64zM2.64 22h3v1.64h-3zM40.36 22h3v1.64h-3zM25 2.64h0.82v1h-0.82zM25 42.36h0.82v1h-0.82zM2.64 25h1v0.82h-1zM42.36 25h1v0.82h-1zM20.18 2.64h0.82v1h-0.82zM20.18 42.36h0.82v1h-0.82zM2.64 20.18h1v0.82h-1zM42.36 20.18h1v0.82h-1zM28 2.64h0.82v1h-0.82zM28 42.36h0.82v1h-0.82zM2.64 28h1v0.82h-1zM42.36 28h1v0.82h-1zM17.18 2.64h0.82v1h-0.82zM17.18 42.36h0.82v1h-0.82zM2.64 17.18h1v0.82h-1zM42.36 17.18h1v0.82h-1zM31 2.64h0.82v2h-0.82zM31 41.36h0.82v2h-0.82zM2.64 31h2v0.82h-2zM41.36 31h2v0.82h-2zM14.18 2.64h0.82v2h-0.82zM14.18 41.36h0.82v2h-0.82zM2.64 14.18h2v0.82h-2zM41.36 14.18h2v0.82h-2zM34 2.64h0.82v1h-0.82zM34 42.36h0.82v1h-0.82zM2.64 34h1v0.82h-1zM42.36 34h1v0.82h-1zM11.18 2.64h0.82v1h-0.82zM11.18 42.36h0.82v1h-0.82zM2.64 11.18h1v0.82h-1zM42.36 11.18h1v0.82h-1zM36 2.64h0.82v1h-0.82zM36 42.36h0.82v1h-0.82zM2.64 36h1v0.82h-1zM42.36 36h1v0.82h-1zM9.18 2.64h0.82v1h-0.82zM9.18 42.36h0.82v1h-0.82zM2.64 9.18h1v0.82h-1zM42.36 9.18h1v0.82h-1z"/><circle cx="23" cy="23" r="4.59" fill="none" stroke="#3fd8a4" stroke-width="0.82" opacity="0.26"/><circle cx="23" cy="23" r="8.59" fill="none" stroke="#3fd8a4" stroke-width="0.82" opacity="0.36"/><circle cx="23" cy="23" r="12.59" fill="none" stroke="#3fd8a4" stroke-width="0.82" opacity="0.5"/><circle cx="23" cy="23" r="17.59" fill="none" stroke="#3fd8a4" stroke-width="0.82" opacity="0.88"/><path fill="#3fd8a4" fill-opacity="0.42" d="M6 22.59h35v0.82h-35zM22.59 6h0.82v35h-0.82z"/><path d="M23 23L33.62 9.41A17.25 17.25 0 0 0 13.35 8.7Z" fill="#3fd8a4" fill-opacity="0.02"/><path d="M23 23L33.62 9.41A17.25 17.25 0 0 0 17.67 6.59Z" fill="#3fd8a4" fill-opacity="0.028"/><path d="M23 23L33.62 9.41A17.25 17.25 0 0 0 21.8 5.79Z" fill="#3fd8a4" fill-opacity="0.04"/><path d="M23 23L33.62 9.41A17.25 17.25 0 0 0 25.4 5.92Z" fill="#3fd8a4" fill-opacity="0.055"/><path d="M23 23L33.62 9.41A17.25 17.25 0 0 0 28.33 6.59Z" fill="#3fd8a4" fill-opacity="0.07"/><path d="M23 23L33.62 9.41A17.25 17.25 0 0 0 30.56 7.5Z" fill="#3fd8a4" fill-opacity="0.09"/><path d="M23 23L33.62 9.41A17.25 17.25 0 0 0 32.14 8.37Z" fill="#3fd8a4" fill-opacity="0.11"/><path d="M23 23L33.62 9.41" stroke="#8ff5d2" stroke-width="0.82" stroke-linecap="butt" fill="none"/><circle cx="23" cy="23" r="1.4" fill="#8ff5d2"/><circle cx="27.64" cy="14.27" r="5.06" fill="#ffb52e" fill-opacity="0.075"/><circle cx="27.64" cy="14.27" r="4.34" fill="#ffb52e" fill-opacity="0.075"/><circle cx="27.64" cy="14.27" r="3.61" fill="#ffb52e" fill-opacity="0.075"/><circle cx="27.64" cy="14.27" r="2.89" fill="#ffb52e" fill-opacity="0.075"/><circle cx="27.64" cy="14.27" r="2.17" fill="#ffb52e" fill-opacity="0.075"/><circle cx="27.64" cy="14.27" r="1.45" fill="#ffb52e" fill-opacity="0.075"/><circle cx="27.64" cy="14.27" r="0.72" fill="#ffb52e" fill-opacity="0.075"/><circle cx="27.64" cy="14.27" r="1.7" fill="#ffc247"/><circle cx="27.64" cy="14.27" r="0.8" fill="#fff3c9"/></svg>',
    # Squared KP Radio web icon for apps.karpage.com. PWA/home-screen icons stay on the iOS squircle assets.
    "radio": '<img src="radio/icons/icon-square.svg" alt="" width="192" height="192" decoding="async">',
    "stack": '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="0.6" stroke-linecap="square" stroke-linejoin="miter"><rect x="5.5" y="4.2" width="21" height="3.8"/><rect x="5.5" y="8.7" width="21" height="3.8"/><rect x="5.5" y="13.2" width="21" height="3.8"/><rect x="5.5" y="17.7" width="21" height="3.8"/><rect x="4.2" y="22.2" width="23.6" height="5.8"/><rect x="7.6" y="5.6" width="6.4" height="1" fill="currentColor" stroke="none" opacity="0.85"/><circle cx="23.2" cy="10.6" r="1"/><rect x="7.6" y="14.9" width="8" height="0.8" fill="currentColor" stroke="none" opacity="0.85"/><circle cx="23.2" cy="19.6" r="1"/><rect x="7" y="24" width="6.2" height="2.2" stroke-width="0.48"/><circle cx="23.6" cy="25.1" r="1.5"/><rect x="16.6" y="24.4" width="1.4" height="1.4" fill="currentColor" stroke="none"/></svg>',
}


def mark_year():
    filled = {(1, 0), (2, 0), (0, 1), (1, 2), (3, 2)}
    rects = "".join(
        '<rect x="%.1f" y="%.1f" width="5" height="5.4"%s/>'
        % (4 + c * 6.4, 5.5 + r * 7.2, ' fill="currentColor"' if (c, r) in filled else "")
        for r in range(3) for c in range(4))
    return '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1">%s</svg>' % rects


MARKS["year"] = mark_year()
e = lambda s: escape(str(s), quote=True)


# Glyph bounds (measured from the rendered SVGs) so a boxed mark can fill its square edge to edge.
TIGHT = {"kp": "0 0 2500 4172", "raptor": "1.25 1.25 29.5 29.5", "car": "4.5 10.85 25 10.65",
         "rain": "3 2 26 28", "launch": "4.2 6.2 23.6 19.6", "year": "3.5 5 25.3 20.85",
         "heli": "0 0 28 28", "sky": "0 0 46 46", "deck": "4 5 24 22",
         "radio": "0 0 192 192", "stack": "4.2 4.2 23.6 23.8"}


def mark(app, cls="mark"):
    svg = MARKS.get(app.get("mark"), "")
    if "big" in cls and app.get("mark") in TIGHT:
        svg = re.sub(r'viewBox="[^"]*"', 'viewBox="%s"' % TIGHT[app["mark"]], svg, count=1)
    if app.get("mark") == "kp":
        cls += " kp"
    return '<span class="%s" aria-hidden="true">%s</span>' % (cls, svg)


# Small inline glyphs that sit beside a word (monochrome, sized to the text).
# Omarchy: official mark (MIT, github.com/basecamp/omarchy; vector via Simple Icons).
# Tux: Simple Icons "linux" silhouette of Larry Ewing's Tux (made with The GIMP).
GLYPHS = {
    "omarchy": ("0 0 24 24", "M0 0v24h12.8v-3.2h8V3.2h-3.2v1.6h1.6v14.4H4.8V4.8h8V1.6h9.6v20.8h-8V24H24V0Zm1.6 1.6h9.6v1.6h-8v8H1.6Zm0 11.2h1.6v8h8v1.6H1.6Z"),
    "linux": ("0 0 24 24", "M12.504 0c-.155 0-.315.008-.48.021-4.226.333-3.105 4.807-3.17 6.298-.076 1.092-.3 1.953-1.05 3.02-.885 1.051-2.127 2.75-2.716 4.521-.278.832-.41 1.684-.287 2.489a.424.424 0 00-.11.135c-.26.268-.45.6-.663.839-.199.199-.485.267-.797.4-.313.136-.658.269-.864.68-.09.189-.136.394-.132.602 0 .199.027.4.055.536.058.399.116.728.04.97-.249.68-.28 1.145-.106 1.484.174.334.535.47.94.601.81.2 1.91.135 2.774.6.926.466 1.866.67 2.616.47.526-.116.97-.464 1.208-.946.587-.003 1.23-.269 2.26-.334.699-.058 1.574.267 2.577.2.025.134.063.198.114.333l.003.003c.391.778 1.113 1.132 1.884 1.071.771-.06 1.592-.536 2.257-1.306.631-.765 1.683-1.084 2.378-1.503.348-.199.629-.469.649-.853.023-.4-.2-.811-.714-1.376v-.097l-.003-.003c-.17-.2-.25-.535-.338-.926-.085-.401-.182-.786-.492-1.046h-.003c-.059-.054-.123-.067-.188-.135a.357.357 0 00-.19-.064c.431-1.278.264-2.55-.173-3.694-.533-1.41-1.465-2.638-2.175-3.483-.796-1.005-1.576-1.957-1.56-3.368.026-2.152.236-6.133-3.544-6.139zm.529 3.405h.013c.213 0 .396.062.584.198.19.135.33.332.438.533.105.259.158.459.166.724 0-.02.006-.04.006-.06v.105a.086.086 0 01-.004-.021l-.004-.024a1.807 1.807 0 01-.15.706.953.953 0 01-.213.335.71.71 0 00-.088-.042c-.104-.045-.198-.064-.284-.133a1.312 1.312 0 00-.22-.066c.05-.06.146-.133.183-.198.053-.128.082-.264.088-.402v-.02a1.21 1.21 0 00-.061-.4c-.045-.134-.101-.2-.183-.333-.084-.066-.167-.132-.267-.132h-.016c-.093 0-.176.03-.262.132a.8.8 0 00-.205.334 1.18 1.18 0 00-.09.4v.019c.002.089.008.179.02.267-.193-.067-.438-.135-.607-.202a1.635 1.635 0 01-.018-.2v-.02a1.772 1.772 0 01.15-.768c.082-.22.232-.406.43-.533a.985.985 0 01.594-.2zm-2.962.059h.036c.142 0 .27.048.399.135.146.129.264.288.344.465.09.199.14.4.153.667v.004c.007.134.006.2-.002.266v.08c-.03.007-.056.018-.083.024-.152.055-.274.135-.393.2.012-.09.013-.18.003-.267v-.015c-.012-.133-.04-.2-.082-.333a.613.613 0 00-.166-.267.248.248 0 00-.183-.064h-.021c-.071.006-.13.04-.186.132a.552.552 0 00-.12.27.944.944 0 00-.023.33v.015c.012.135.037.2.08.334.046.134.098.2.166.268.01.009.02.018.034.024-.07.057-.117.07-.176.136a.304.304 0 01-.131.068 2.62 2.62 0 01-.275-.402 1.772 1.772 0 01-.155-.667 1.759 1.759 0 01.08-.668 1.43 1.43 0 01.283-.535c.128-.133.26-.2.418-.2zm1.37 1.706c.332 0 .733.065 1.216.399.293.2.523.269 1.052.468h.003c.255.136.405.266.478.399v-.131a.571.571 0 01.016.47c-.123.31-.516.643-1.063.842v.002c-.268.135-.501.333-.775.465-.276.135-.588.292-1.012.267a1.139 1.139 0 01-.448-.067 3.566 3.566 0 01-.322-.198c-.195-.135-.363-.332-.612-.465v-.005h-.005c-.4-.246-.616-.512-.686-.71-.07-.268-.005-.47.193-.6.224-.135.38-.271.483-.336.104-.074.143-.102.176-.131h.002v-.003c.169-.202.436-.47.839-.601.139-.036.294-.065.466-.065zm2.8 2.142c.358 1.417 1.196 3.475 1.735 4.473.286.534.855 1.659 1.102 3.024.156-.005.33.018.513.064.646-1.671-.546-3.467-1.089-3.966-.22-.2-.232-.335-.123-.335.59.534 1.365 1.572 1.646 2.757.13.535.16 1.104.021 1.67.067.028.135.06.205.067 1.032.534 1.413.938 1.23 1.537v-.043c-.06-.003-.12 0-.18 0h-.016c.151-.467-.182-.825-1.065-1.224-.915-.4-1.646-.336-1.77.465-.008.043-.013.066-.018.135-.068.023-.139.053-.209.064-.43.268-.662.669-.793 1.187-.13.533-.17 1.156-.205 1.869v.003c-.02.334-.17.838-.319 1.35-1.5 1.072-3.58 1.538-5.348.334a2.645 2.645 0 00-.402-.533 1.45 1.45 0 00-.275-.333c.182 0 .338-.03.465-.067a.615.615 0 00.314-.334c.108-.267 0-.697-.345-1.163-.345-.467-.931-.995-1.788-1.521-.63-.4-.986-.87-1.15-1.396-.165-.534-.143-1.085-.015-1.645.245-1.07.873-2.11 1.274-2.763.107-.065.037.135-.408.974-.396.751-1.14 2.497-.122 3.854a8.123 8.123 0 01.647-2.876c.564-1.278 1.743-3.504 1.836-5.268.048.036.217.135.289.202.218.133.38.333.59.465.21.201.477.335.876.335.039.003.075.006.11.006.412 0 .73-.134.997-.268.29-.134.52-.334.74-.4h.005c.467-.135.835-.402 1.044-.7zm2.185 8.958c.037.6.343 1.245.882 1.377.588.134 1.434-.333 1.791-.765l.211-.01c.315-.007.577.01.847.268l.003.003c.208.199.305.53.391.876.085.4.154.78.409 1.066.486.527.645.906.636 1.14l.003-.007v.018l-.003-.012c-.015.262-.185.396-.498.595-.63.401-1.746.712-2.457 1.57-.618.737-1.37 1.14-2.036 1.191-.664.053-1.237-.2-1.574-.898l-.005-.003c-.21-.4-.12-1.025.056-1.69.176-.668.428-1.344.463-1.897.037-.714.076-1.335.195-1.814.12-.465.308-.797.641-.984l.045-.022zm-10.814.049h.01c.053 0 .105.005.157.014.376.055.706.333 1.023.752l.91 1.664.003.003c.243.533.754 1.064 1.189 1.637.434.598.77 1.131.729 1.57v.006c-.057.744-.48 1.148-1.125 1.294-.645.135-1.52.002-2.395-.464-.968-.536-2.118-.469-2.857-.602-.369-.066-.61-.2-.723-.4-.11-.2-.113-.602.123-1.23v-.004l.002-.003c.117-.334.03-.752-.027-1.118-.055-.401-.083-.71.043-.94.16-.334.396-.4.69-.533.294-.135.64-.202.915-.47h.002v-.002c.256-.268.445-.601.668-.838.19-.201.38-.336.663-.336zm7.159-9.074c-.435.201-.945.535-1.488.535-.542 0-.97-.267-1.28-.466-.154-.134-.28-.268-.373-.335-.164-.134-.144-.333-.074-.333.109.016.129.134.199.2.096.066.215.2.36.333.292.2.68.467 1.167.467.485 0 1.053-.267 1.398-.466.195-.135.445-.334.648-.467.156-.136.149-.267.279-.267.128.016.034.134-.147.332a8.097 8.097 0 01-.69.468zm-1.082-1.583V5.64c-.006-.02.013-.042.029-.05.074-.043.18-.027.26.004.063 0 .16.067.15.135-.006.049-.085.066-.135.066-.055 0-.092-.043-.141-.068-.052-.018-.146-.008-.163-.065zm-.551 0c-.02.058-.113.049-.166.066-.047.025-.086.068-.14.068-.05 0-.13-.02-.136-.068-.01-.066.088-.133.15-.133.08-.031.184-.047.259-.005.019.009.036.03.03.05v.02h.003z"),
}


def glyph(name):
    if name == "kp":
        svg = re.sub(r'viewBox="[^"]*"', 'viewBox="%s"' % TIGHT["kp"], MARKS["kp"], count=1)
        return svg.replace("<svg ", '<svg class="g" aria-hidden="true" focusable="false" ', 1)
    vb, d = GLYPHS[name]
    return '<svg class="g" viewBox="%s" aria-hidden="true" focusable="false"><path fill="currentColor" d="%s"/></svg>' % (vb, d)


# Android robot (Simple Icons "android"). The Android robot is reproduced or modified from work
# created and shared by Google and used according to terms described in the Creative Commons 3.0
# Attribution License. No Apple or Chrome logos: their guidelines need written permission.
GLYPHS["android"] = ("0 0 24 24", "M18.4395 5.5586c-.675 1.1664-1.352 2.3318-2.0274 3.498-.0366-.0155-.0742-.0286-.1113-.043-1.8249-.6957-3.484-.8-4.42-.787-1.8551.0185-3.3544.4643-4.2597.8203-.084-.1494-1.7526-3.021-2.0215-3.4864a1.1451 1.1451 0 0 0-.1406-.1914c-.3312-.364-.9054-.4859-1.379-.203-.475.282-.7136.9361-.3886 1.5019 1.9466 3.3696-.0966-.2158 1.9473 3.3593.0172.031-.4946.2642-1.3926 1.0177C2.8987 12.176.452 14.772 0 18.9902h24c-.119-1.1108-.3686-2.099-.7461-3.0683-.7438-1.9118-1.8435-3.2928-2.7402-4.1836a12.1048 12.1048 0 0 0-2.1309-1.6875c.6594-1.122 1.312-2.2559 1.9649-3.3848.2077-.3615.1886-.7956-.0079-1.1191a1.1001 1.1001 0 0 0-.8515-.5332c-.5225-.0536-.9392.3128-1.0488.5449zm-.0391 8.461c.3944.5926.324 1.3306-.1563 1.6503-.4799.3197-1.188.0985-1.582-.4941-.3944-.5927-.324-1.3307.1563-1.6504.4727-.315 1.1812-.1086 1.582.4941zM7.207 13.5273c.4803.3197.5506 1.0577.1563 1.6504-.394.5926-1.1038.8138-1.584.4941-.48-.3197-.5503-1.0577-.1563-1.6504.4008-.6021 1.1087-.8106 1.584-.4941z")

# Generic UI symbols drawn for the install steps (our own line drawings, square caps).
def _ui(d):
    return ('<svg class="ui" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" '
            'stroke-width="2" stroke-linecap="square" stroke-linejoin="miter">%s</svg>') % d
UI_ICONS = {
    "share": _ui('<path d="M8.5 9H5v12h14V9h-3.5M12 2.5V15M8 6.5l4-4 4 4"/>'),
    "addsq": _ui('<path d="M4 4h16v16H4zM12 8v8M8 12h8"/>'),
    "more": _ui('<path d="M11 4h2v2h-2zM11 11h2v2h-2zM11 18h2v2h-2z"/>'),
    "install": _ui('<path d="M3 4h18v13H3zM8 21h8M12 7v6.5M9 10.5l3 3 3-3"/>'),
}

TAG_GLYPHS = {"OMARCHY": "omarchy", "LINUX": "linux"}


def tag_html(tag):
    return " · ".join(('<span class="gt">%s%s</span>' % (glyph(TAG_GLYPHS[t]), e(t))) if t in TAG_GLYPHS else e(t)
                      for t in tag.split(" · "))


def picture(shot, eager=False):
    base = "img/" + shot["id"]
    x2 = shot.get("x2")
    src = []
    if shot.get("avif"):
        src.append('<source type="image/avif" srcset="%s">' % (base + ".avif" + (" 1x, %s-2x.avif 2x" % base if x2 else "")))
    src.append('<source type="image/webp" srcset="%s">' % (base + ".webp" + (" 1x, %s-2x.webp 2x" % base if x2 else "")))
    load = 'loading="eager" fetchpriority="high"' if eager else 'loading="lazy"'
    return '<picture>%s<img src="%s.%s" alt="%s" width="%d" height="%d" decoding="async" %s></picture>' % (
        "".join(src), base, shot.get("format", "png"), e(shot.get("alt") or ""), shot["w"], shot["h"], load)


def full_src(shot):
    return "img/%s%s" % (shot["id"], "-2x.webp" if shot.get("x2") else "." + shot.get("format", "png"))


HOME_OG_ALT = "Kar Page Apps: a jade terminal window running ~/apps $ ls"


def og_src(app):
    og = app.get("og")
    if og:
        src = og["src"] if isinstance(og, dict) else og
        return src if str(src).startswith("img/") else "img/" + src
    if not app["shots"]:
        return ""
    return full_src(app["shots"][0])


def og_image(app):
    src = og_src(app)
    return "%s/%s" % (BASE, src) if src else ""


def og_image_meta(app):
    og = app.get("og")
    if not isinstance(og, dict):
        return ""
    bits = []
    if og.get("type"):
        bits.append('<meta property="og:image:type" content="%s">\n' % e(og["type"]))
    if og.get("w"):
        bits.append('<meta property="og:image:width" content="%d">\n' % og["w"])
    if og.get("h"):
        bits.append('<meta property="og:image:height" content="%d">\n' % og["h"])
    if og.get("alt"):
        bits.append('<meta property="og:image:alt" content="%s">\n' % e(og["alt"]))
    return "".join(bits)


def tile_shot(app):
    return app.get("cover") or (app["shots"][0] if app["shots"] else None)


MANIFEST = {
    "name": "Kar Page Apps",
    "short_name": "Kar Page Apps",
    "start_url": "/",
    "scope": "/",
    "display": "browser",
    "background_color": "#000000",
    "theme_color": "#000000",
    "icons": [
        {"src": "/icon-192.png", "sizes": "192x192", "type": "image/png"},
        {"src": "/icon-512.png", "sizes": "512x512", "type": "image/png"},
        {"src": "/favicon.svg", "sizes": "any", "type": "image/svg+xml"},
    ],
}


def head(title, desc, keywords, path, image, image_meta="", csp=CSP,
         apple_touch="apple-touch-icon.png", apple_touch_sizes="", manifest="site.webmanifest", install_meta=""):
    card = "summary_large_image" if image else "summary"
    img = ('<meta property="og:image" content="%s">\n%s<meta name="twitter:image" content="%s">\n' % (e(image), image_meta, e(image))) if image else ""
    touch_sizes = (' sizes="%s"' % e(apple_touch_sizes)) if apple_touch_sizes else ""
    return """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<meta name="color-scheme" content="dark">
<meta name="theme-color" content="#000000">
%s<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="%s">
<title>%s</title>
<meta name="description" content="%s">
<meta name="keywords" content="%s">
<link rel="canonical" href="%s">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Kar Page Apps">
<meta property="og:title" content="%s">
<meta property="og:description" content="%s">
<meta property="og:url" content="%s">
%s<meta name="twitter:card" content="%s">
<link rel="icon" href="favicon.ico" sizes="16x16 32x32 48x48">
<link rel="icon" href="favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon"%s href="%s">
<link rel="manifest" href="%s">
<link rel="preload" href="fonts/ShareTechMono-Regular.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="styles.css">
</head>
""" % (install_meta, csp, e(title), e(desc), e(keywords), e(BASE + path), e(title), e(desc), e(BASE + path), img, card,
       touch_sizes, e(apple_touch), e(manifest))


def size(n):
    if n >= 1_000_000:
        return "%.1f MB" % (n / 1_000_000)
    return "%d KB" % round(n / 1000)


def install_detail(app):
    f = app.get("facts")
    if not f:
        return ""
    if "installBytes" in f:
        return "installs %d files · %s · %s clone" % (len(app.get("installFiles", [])), size(f["installBytes"]), size(f["downloadBytes"]))
    return "%s download · %s on disk · %d files · %s without screenshots" % (
        size(f["downloadBytes"]), size(f["repoBytes"]), f["files"], size(f["appBytes"]))


def source_detail(app):
    f = app.get("facts") or {}
    parts = [f.get("license"), f.get("release"), f.get("commit") and "%s · %s" % (f["commit"], f["commitDate"])]
    return " · ".join(x for x in parts if x)


def tile_detail(app):
    f = app.get("facts")
    if f:
        parts = [f.get("license"), f.get("release") or f.get("commit"),
                 size(f["installBytes"]) + " install" if "installBytes" in f else size(f["downloadBytes"]) + " download"]
        if app.get("listing"):
            parts = ["on plugins.omarchy.org", f.get("license"), parts[2]]
        return " · ".join(x for x in parts if x)
    if app.get("open"):
        return app["open"][1]
    if app.get("status") == "public":
        return " · ".join(filter(None, (app.get("license"), "public source")))
    return "no release yet · demo data"


def act(kind, main, detail, href=None, copy_id=None, new_tab=False):
    det = '<small>%s</small>' % e(detail) if detail else ""
    if copy_id is not None:
        return ('<div class="act act-install"><span class="act-k">%s</span><pre><code id="%s">%s</code></pre>%s'
                '<button class="copy" type="button" data-copy="%s" aria-label="Copy install command">COPY</button></div>'
                % (e(kind), copy_id, e(main), det, copy_id))
    k = e(kind)
    tgt = ' target="_blank"' if new_tab else ""
    rel = "noopener noreferrer" if new_tab else "noopener"
    return ('<a class="act" href="%s"%s rel="%s"><span class="act-k">%s <i aria-hidden="true">↗</i></span><span class="act-v">%s</span>%s</a>'
            % (e(href), tgt, rel, k, e(main), det))


def launch_detail(href):
    return "opens in a new tab · runs in the browser" if href.startswith("/") else "web app · runs in the browser"


def launch_card(app, live=False):
    """Hero launcher: a full-width machined key, not a spec card. Same href and new-tab rules as before."""
    href = app["open"][1].rstrip("/") + "/" if live else app["open"][1]
    local = href.startswith("/")
    cls = "live-open launch" if live else "act launch"
    extra = ""
    aria = ' aria-label="Open %s in a new tab"' % e(app["name"])
    if app.get("slug") == "kp-radio":
        cls += " kpr-launch"
        extra = '<img class="kpr-launch-ico" src="radio/icons/icon-square.svg" alt="" width="192" height="192" decoding="async">'
    elif app.get("slug") == "omakardeck":
        cls += " deck-launch-btn"
        aria = ' aria-label="Launch board: open OmaKarDeck in a new tab"'
    tgt = ' target="_blank"' if local or live else ""
    rel = "noopener noreferrer" if local or live else "noopener"
    shown = href if live else app["open"][1]
    return (
        '<a class="%s" href="%s"%s rel="%s"%s>'
        '<span class="launch-led" aria-hidden="true"></span>%s'
        '<span class="launch-copy"><span class="act-k">OPEN THE APP <i aria-hidden="true">↗</i></span>'
        '<span class="act-v">%s</span><small>%s</small></span>'
        '<span class="launch-key" aria-hidden="true">ENTER</span></a>'
        % (cls, e(href), tgt, rel, aria, extra, e(shown), e(launch_detail(app["open"][1])))
    )


def launch_dock(app):
    """Compact open control. Hidden until site.js sees the hero launcher leave, or fail to fill, the viewport."""
    if not app.get("open"):
        return ""
    href = app["open"][1]
    tgt = ' target="_blank"'
    rel = "noopener noreferrer"
    return (
        '<div class="launch-dock" id="launch-dock" hidden>'
        '<a class="launch-dock-btn" href="%s"%s rel="%s" aria-label="Open %s in a new tab">'
        '<span class="launch-led" aria-hidden="true"></span>'
        '<span class="launch-dock-k">OPEN THE APP</span>'
        '<span class="launch-dock-route">%s</span>'
        '<i aria-hidden="true">↗</i></a></div>'
        % (e(href), tgt, rel, e(app["name"]), e(href))
    )


def live(app):
    """Kar Page: the public karpage.app homepage, live in a phone-shaped frame sized to the viewport height.
    Plain markup, so it works without JS; the frame is one cursor stop (Enter moves focus into the app)."""
    home = app["open"][1].rstrip("/") + "/"
    name = e(app["name"])
    return (
        '<div class="live">'
        '%s'
        '<div class="live-phone" data-kf tabindex="0" aria-label="%s, live. Press Enter to use it, click outside it to leave.">'
        '<iframe class="live-frame" src="%s" title="%s, live app" loading="eager" '
        'sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox" '
        'referrerpolicy="strict-origin-when-cross-origin" allow="fullscreen"></iframe>'
        '</div>'
        '</div>' % (launch_card(app, live=True), name, e(home), name))


def actions(app):
    out = []
    if app.get("install"):
        out.append(act("INSTALL", app["install"][0][1], install_detail(app), copy_id="act-install"))
    if app.get("open") and not app.get("embed"):
        out.append(launch_card(app))
    for label, href in app["links"]:
        if label == "SOURCE":
            out.append(act("SOURCE", href.replace("https://", ""), source_detail(app), href=href))
        else:
            detail = "Omarchy plugin marketplace · listed 2026-10-28 · io.github.karpage.oma-year" if label == "MARKETPLACE" else ""
            out.append(act(label, href, detail, href=href))
    if app.get("review"):
        out.append(act("MARKETPLACE REVIEW", app["review"].replace("https://", ""), "submitted to the Omarchy plugin marketplace · open · in review", href=app["review"]))
    if app.get("listing") and not any(l == "MARKETPLACE" for l, _ in app["links"]):
        out.append(act("MARKETPLACE", app["listing"].replace("https://", ""), "Omarchy plugin marketplace · listed · " + app["listing"].rsplit("=", 1)[1], href=app["listing"], new_tab=True))
    if not out:
        return ""
    note = ""
    f = app.get("facts")
    if f:
        note = '<p class="act-note">Sizes measured %s from a depth-1 clone of github.com/%s.</p>' % (e(f["measured"]), e(app["repo"]))
    cls = "acts acts-3" if len(out) == 3 and media_top(app) else "acts"
    if app.get("open") and not app.get("embed") and len(out) == 1:
        cls += " acts-launch"
    return '<div class="%s">%s</div>%s' % (cls, "".join(out), note)


def status_badge(app):
    return '<span class="badge s-%s">%s</span>' % (e(app["status"].replace(" ", "-")), e(app["status"].upper()))


def app_window(app, which):
    w = app["window"]
    t = w[which]
    img = ('<img src="img/%s.webp" srcset="img/%s.webp 1x, img/%s-2x.webp 2x" alt="%s" width="%d" height="%d" decoding="async" loading="lazy">'
           % (t["id"], t["id"], t["id"], e(w["alt"]), t["w"], t["h"]))
    return ('<div class="win"><div class="win-bar"><span class="win-ctl" aria-hidden="true"><i></i><i></i><i></i></span><b>%s%s</b></div>'
            '<div class="win-body">%s</div></div>' % (glyph("kp"), e(w["title"]), img))


def placeholder(app, small=False):
    cmd = "" if small else '<code>$ chromium --app=https://karpage.app</code>'
    return ('<div class="placeholder" role="img" aria-label="No screenshot yet for %s">%s<b>%s</b>%s<small>SCREENSHOT COMING SOON</small></div>'
            % (e(app["name"]), mark(app, "ph-mark"), e(app["name"].upper()), cmd))


FOOT = """<footer class="foot">
<div class="foot-top">
<div class="foot-main">
<p class="foot-brand">KARPAGE · BUILT FOR OMARCHY</p>
<p>The open-source apps are MIT licensed and link to their source. The Kar Page app itself is a private codebase.</p>
<p>Unofficial. Not affiliated with or endorsed by Omarchy, Tesla, SpaceX or NASA. Screenshots use demo data or openly licensed footage.</p>
</div>
<blockquote class="foot-note"><p>Free and open, the way computers were meant to be. Fork it, fix it, make it yours.</p><cite>— Nik</cite></blockquote>
</div>
<div class="foot-legal"><span>© 2026 Kar Page</span><nav aria-label="Footer"><a href="https://github.com/KarPage" rel="noopener noreferrer" target="_blank">Source</a>%CREDITS%<a href="mailto:support@karpage.com">support@karpage.com</a></nav></div>
</footer>
<script src="site.js"></script>
</body>
</html>
"""
FOOT = FOOT.replace("KARPAGE · BUILT FOR OMARCHY", glyph("kp") + "KARPAGE · BUILT FOR " + glyph("omarchy") + "OMARCHY")
# Home has no credits section; each app page links its own Licenses / Credits block.
FOOT_HOME = FOOT.replace("%CREDITS%", "")
FOOT_APP = FOOT.replace("%CREDITS%", '<a href="#credits">Licenses · Credits</a>')


FILTERS = [
    ("all", "apps", lambda a: True),
    ("open", "open source · MIT", lambda a: bool(a.get("license") and a.get("repo"))),
    ("marketplace", "on omarchy marketplace", lambda a: a["status"] == "marketplace"),
    ("review", "marketplace review", lambda a: a["status"] == "in review"),
    ("soon", "coming soon", lambda a: a["status"] == "coming soon"),
]


def tags(app):
    return " ".join(k for k, _, f in FILTERS if f(app))


def row_line(key, app):
    f = app.get("facts") or {}
    if key == "marketplace" and app.get("listing"):
        return app["listing"].replace("https://", ""), app["listing"]
    if key == "review" and app.get("review"):
        return "submission #%s · open · review pending" % app["review"].rsplit("/", 1)[1], app["review"]
    if app.get("repo"):
        parts = [f.get("license"), "github.com/" + app["repo"], f.get("release") or f.get("commit")]
        return " · ".join(x for x in parts if x), "https://github.com/" + app["repo"]
    if app.get("open"):
        return app["open"][1], app["open"][1]
    return "no release yet · demo data only", ""


def board(apps):
    boxes, panels = [], []
    for key, label, f in FILTERS:
        hits = [a for a in apps if f(a)]
        if not hits:
            continue
        n = "%d app%s" % (len(hits), "" if len(hits) == 1 else "s")
        if key != "all" and len(hits) <= 2:
            n += ": " + ", ".join(a["name"] for a in hits)
        boxes.append('<button class="stat" type="button" aria-pressed="false" aria-controls="panel" data-filter="%s" data-hint="&gt; %s — %s">'
                     '<span class="led" aria-hidden="true"></span><span class="stat-k">%s</span><span class="stat-v">%d%s</span></button>'
                     % (key, e("all apps" if key == "all" else label), e(n),
                        e(label), len(hits), glyph("omarchy").replace('class="g"', 'class="g sg"', 1) if key == "marketplace" else ""))
        rows = []
        for a in hits:
            line, href = row_line(key, a)
            ext = ('<a class="row-ext" href="%s" rel="noopener">%s ↗</a>' % (e(href), e(line))) if href else '<span class="row-ext">%s</span>' % e(line)
            rows.append('<li><a class="row-app" href="/%s">%s<span>%s</span></a>%s%s</li>'
                        % (e(a["slug"]), mark(a), e(a["name"]), status_badge(a), ext))
        panels.append('<div class="panel-body" data-panel="%s" hidden><p class="panel-h">&gt; filter --%s <span>%d match%s</span></p><ul class="rows">%s</ul></div>'
                      % (key, key, len(hits), "" if len(hits) == 1 else "es", "".join(rows)))
    idle = '<div class="panel-body" data-panel="" ><p class="panel-h">&gt; select a box to filter <span>%d apps online</span></p></div>' % len(apps)
    return ('<div class="board" role="group" aria-label="Filter apps">%s</div>'
            '<div class="traces" aria-hidden="true"></div>'
            '<section class="panel" id="panel" aria-live="polite" aria-label="Selection"><div class="panel-top"><span>PREVIEW</span>'
            '<button class="reset" type="button" hidden>× ALL</button></div><p class="panel-h panel-hint" aria-hidden="true" hidden></p>%s%s</section>'
            % ("".join(boxes), idle, "".join(panels)))


# Hero subtitle type loop: one short terminal-style line per app, in grid order, then
# The loop opens with the tagline as a shell comment. Each line is cut down from that app's
# own tagline in apps.json (no new claims). The tagline is the static fallback.
TW = {
    "kar-page": "/kar-page \u2014 your cars. your story.",
    "omaraptor": "/omaraptor \u2014 youtube player for omarchy",
    "oma-year": "/oma-year \u2014 your year on one screen",
    "launcher": "/launcher \u2014 kar page as a desktop app",
    "omakardeck": "/omakardeck \u2014 your home dashboard",
    "kp-radio": "/kp-radio \u2014 world radio for your phone",
    "karpage-stack": "/karpage-stack \u2014 a hi-fi tower you operate by hand",
}


TAG = "# " + SUBTITLE.lower()
def tw_lines(apps):
    return "|".join([TAG] + [TW[a["slug"]] for a in apps if a["slug"] in TW])


def loop_media(app, controls=False):
    """A poster-first loop: attach video sources only when motion is allowed."""
    r = app["loop"]
    video = ('<video class="rain-video" data-rain-loop width="%d" height="%d" poster="%s" '
             'autoplay muted loop playsinline preload="none" aria-label="%s">%s</video>' % (
                 r["w"], r["h"], e(r["poster"]), e(r["label"]),
                 "".join('<source data-src="%s" type="video/%s">' % (e(r[k]), k) for k in ("webm", "mp4"))))
    poster = '<img class="rain-poster" src="%s" alt="%s" width="%d" height="%d" decoding="async">' % (
        e(r["poster"]), e(r["label"]), r["w"], r["h"])
    button = '<button class="rain-toggle" type="button" hidden>Pause animation</button>' if controls else ""
    return '<div class="rain-loop">%s%s%s</div>' % (video, poster, button)


def index(apps):
    tiles = []
    for i, a in enumerate(apps):
        if a.get("thumbs"):
            media = '<div class="tile-shot trio">%s</div>' % "".join(
                '<img src="img/%s.webp" srcset="img/%s.webp 1x, img/%s-2x.webp 2x" alt="%s" width="%d" height="%d" decoding="async" loading="lazy">'
                % (t["id"], t["id"], t["id"], e(t["alt"]), t["w"], t["h"]) for t in a["thumbs"])
        elif a.get("window"):
            media = '<div class="tile-shot winbox">%s</div>' % app_window(a, "tile")
        elif a.get("loop"):
            media = '<div class="tile-shot">%s</div>' % loop_media(a)
        elif tile_shot(a):
            s = tile_shot(a)
            media = '<div class="tile-shot%s">%s</div>' % (" phone" if a.get("frame") == "phone" else "", picture(s, i == 0))
        else:
            media = '<div class="tile-shot">%s</div>' % placeholder(a, small=True)
        tiles.append("""<li data-tags="%s"><a class="tile" href="/%s">
<div class="tile-bar"><span class="num">%02d</span>%s<span class="tile-path">~/%s</span>%s</div>
%s
<div class="tile-body"><h2>%s</h2><p>%s</p><code class="tile-meta">%s</code><span class="go" aria-hidden="true">OPEN →</span></div>
</a></li>""" % (tags(a), e(a["slug"]), i + 1, mark(a), e(a["slug"]), status_badge(a), media, e(a["name"]), e(a["short"]), e(tile_detail(a))))
    desc = "Kar Page Apps: %s. OmaRaptor Player, a free YouTube video player for Omarchy and Linux, plus Kar Page, Oma Year Planner, the Kar Page Launcher and OmaKarDash." % SUBTITLE.capitalize()
    kw = "Omarchy apps, YouTube player, video player, YouTube video player for Omarchy, YouTube video player for Linux, Hyprland, mpv, yt-dlp, OmaRaptor Player, Kar Page, Oma Year Planner"
    img = BASE + "/img/og-home.png"
    img_meta = ('<meta property="og:image:type" content="image/png">\n<meta property="og:image:width" content="1200">\n'
                '<meta property="og:image:height" content="630">\n<meta property="og:image:alt" content="%s">\n' % e(HOME_OG_ALT))
    return head("Kar Page Apps", desc, kw, "/", img, img_meta) + """<body class="home">
<svg class="kpm-defs" width="0" height="0" aria-hidden="true" focusable="false"><defs><linearGradient id="kpm-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a6f7d8"/><stop offset=".42" stop-color="#3fe0a4"/><stop offset=".5" stop-color="#7cefc4"/><stop offset=".58" stop-color="#3fe0a4"/><stop offset="1" stop-color="#1fb47f"/></linearGradient></defs><symbol id="kpm" viewBox="0 0 2500 4172"><path fill-rule="evenodd" d="M1 4171C0 4170 0 2060 1 2036C9 1872 42 1727 107 1579C117 1556 144 1503 156 1481C235 1339 340 1215 466 1113C584 1017 719 944 864 897C956 867 1055 848 1154 840C1215 835 1289 835 1352 841C1601 861 1838 955 2034 1113C2136 1195 2228 1297 2299 1407C2347 1481 2387 1559 2418 1641C2459 1748 2486 1864 2495 1980C2499 2019 2499 2037 2499 2086C2499 2136 2499 2153 2495 2193C2468 2516 2317 2814 2071 3029C2031 3063 1989 3095 1942 3127C1707 3284 1427 3355 1144 3331C1006 3320 872 3286 745 3230L727 3222 L727 3107C727 3015 727 2993 728 2992C729 2992 737 2996 745 3001C765 3012 812 3035 832 3044C949 3094 1067 3122 1193 3129C1218 3130 1282 3130 1307 3129C1539 3116 1755 3029 1931 2878C2105 2728 2227 2522 2273 2298C2287 2228 2293 2174 2294 2101C2295 2029 2291 1980 2280 1915C2234 1631 2071 1379 1830 1217C1752 1165 1669 1125 1580 1095C1495 1067 1414 1051 1316 1044C1293 1042 1207 1042 1184 1044C1128 1048 1092 1053 1044 1063C910 1089 785 1141 671 1217C572 1283 483 1367 412 1463C329 1574 270 1699 237 1832C223 1888 214 1939 208 2006C207 2024 207 2090 206 3098L206 4172 L103 4172C47 4172 1 4172 1 4171ZM422 4171C422 4170 422 3691 422 3106C423 2113 423 2042 424 2024C427 1990 431 1963 436 1937C463 1785 532 1646 637 1530C661 1503 701 1466 731 1441C851 1345 994 1284 1146 1265C1185 1260 1196 1260 1250 1260C1304 1260 1315 1260 1354 1265C1483 1281 1607 1328 1714 1401C1832 1481 1927 1590 1991 1718C2095 1925 2106 2172 2021 2389C1990 2467 1949 2538 1896 2603C1853 2657 1802 2707 1746 2748C1583 2871 1378 2929 1174 2910C1015 2896 864 2836 740 2738L727 2728 L727 2578C727 2434 727 2429 729 2429C730 2429 732 2432 735 2436C757 2469 796 2514 827 2542C925 2632 1042 2687 1171 2703C1199 2707 1209 2708 1250 2708C1291 2708 1301 2707 1329 2703C1529 2678 1702 2558 1798 2380C1841 2302 1865 2217 1871 2125C1873 2103 1872 2048 1870 2027C1859 1921 1826 1829 1769 1742C1744 1706 1723 1680 1690 1647C1668 1625 1656 1614 1636 1598C1497 1488 1319 1443 1144 1473C952 1506 785 1629 696 1803C660 1873 640 1941 630 2026C629 2041 629 2104 628 3106L628 4172 L525 4172C444 4172 423 4172 422 4171ZM1333 2400L1130 2198 L1130 2300C1130 2356 1130 2409 1129 2419C1127 2447 1123 2465 1111 2488C1089 2532 1048 2565 998 2578C985 2582 970 2584 959 2584L950 2584 L950 2135L951 1686 L953 1674C965 1620 1000 1575 1047 1550C1059 1544 1075 1538 1087 1536C1095 1534 1126 1531 1129 1532C1130 1533 1130 1558 1130 1734L1130 1934 L1268 1793C1366 1693 1408 1650 1414 1645C1420 1640 1428 1636 1438 1631C1456 1622 1466 1618 1483 1614C1494 1612 1496 1612 1516 1612C1535 1612 1540 1612 1548 1614C1576 1620 1601 1631 1630 1651C1644 1660 1646 1663 1645 1664C1645 1666 1294 2026 1269 2051L1254 2067 L1401 2215C1482 2296 1550 2365 1553 2367C1563 2380 1574 2399 1580 2416C1594 2455 1593 2501 1579 2539C1573 2557 1561 2578 1550 2591C1547 2595 1537 2603 1536 2603C1536 2603 1444 2512 1333 2400ZM0 1621C0 1620 0 1255 0 810L0 0 L103 0L206 0 L206 632L206 1262 L196 1276C122 1371 59 1481 13 1598C4 1620 2 1624 0 1621ZM422 1042C422 1041 422 806 422 520L422 0 L525 0L628 0 L628 456L628 911 L610 921C555 951 500 986 447 1026C435 1035 425 1043 424 1043C423 1043 423 1042 422 1042Z"/></symbol></svg>
<a class="skip" href="#apps">Skip to apps</a>
<div class="wrap">
<header class="mast">
<div class="mhead">
<p class="prompt">~/apps <span>$</span> ls</p>
<h1>Kar Page Apps</h1>
<div class="ckrow"><span class="kpbox" aria-hidden="true"><svg class="kpm" viewBox="0 0 2500 4172" aria-hidden="true" focusable="false"><use href="#kpm"/></svg></span><p class="clock" aria-hidden="true"><b>local</b><time>--- -- --- ---- · --:--</time></p></div>
</div>
<p class="lede twl" aria-hidden="true"><span class="tw p" data-tw="%s"><span class="sl">#</span>%s<span class="cursor"></span></span></p>
<p class="keys" aria-hidden="true"><span class="kg"><kbd data-key="ArrowLeft">←</kbd><kbd data-key="ArrowUp">↑</kbd><kbd data-key="ArrowDown">↓</kbd><kbd data-key="ArrowRight">→</kbd><em>move</em></span><span class="kg ks"><span class="ksw"><kbd class="w ent" data-key="Enter"><svg class="kl" viewBox="0 0 84 28" preserveAspectRatio="none" focusable="false"><path d="M.5 .5H83.5V27.5H16.5V15.5H.5Z"/></svg><span>↲ ENTER</span></kbd><kbd class="w spc" data-key=" "><span>SPACE</span></kbd></span><em>select</em></span><span class="kg"><kbd class="w" data-key="Escape">ESC</kbd><em>back</em></span><span class="kg"><kbd class="w" data-key="Shift">⇧</kbd><kbd data-key="?">?</kbd><em>keys</em></span></p>
<p class="ktip" aria-hidden="true"><span>// tip:</span> this site runs on your keyboard · arrows to roam, <b>?</b> for the map</p>
%s
</header>
<main id="apps" tabindex="-1">
<ul class="tiles" id="grid">
%s
</ul>
</main>
""" % (e(tw_lines(apps)), e(TAG[1:]), board(apps), "\n".join(tiles)) + FOOT_HOME


def code_tile(i, label, cmd, detail=""):
    return ('<div class="code"><b>%s</b><pre><code id="cmd-%d">%s</code></pre>%s'
            '<button class="copy" type="button" data-copy="cmd-%d" aria-label="Copy: %s">COPY</button></div>'
            % (e(label), i, e(cmd), '<small>%s</small>' % e(detail) if detail else "", i, e(label.lower())))


def media_top(app):
    """Apps whose real media leads the page: hero shot, optional reel, more shots, then the three cards."""
    return bool(app["shots"] and (app.get("reel") or app.get("mediaTop") or app.get("loop")))


def reel(app):
    """Hero screenshot on top (eager, sized), then the real-app screen recording if there is one (muted loop,
    poster is its own first frame so the box is never black), then the other real screenshots, lazy-loaded.
    No third-party code."""
    if app.get("loop"):
        return ('<figure class="frame hero-shot hero-still">%s<figcaption>%s</figcaption></figure>'
                '<div class="shots">%s</div>' % (loop_media(app, controls=True), e(app["loop"]["cap"]), figs_html(app["shots"])))
    r, shots = app.get("reel"), app["shots"]
    hero = shots[0]
    top = ('<figure class="frame hero-shot hero-still"><a href="%s">%s</a><figcaption>%s</figcaption></figure>'
           % (e(full_src(hero)), picture(hero, True), e(hero.get("cap", ""))))
    if not r:
        return '%s<div class="shots">%s</div>' % (top, figs_html(shots[1:]))
    video = ('<video class="reel" width="%d" height="%d" poster="%s" muted loop playsinline preload="metadata" '
             'disablepictureinpicture aria-label="%s">%s</video>' % (
                 r["w"], r["h"], e(r.get("poster") or full_src(hero)), e(r["label"]),
                 "".join('<source src="%s" type="video/%s">' % (e(r[k]), k) for k in ("webm", "mp4") if r.get(k))))
    return ('%s<figure class="frame reel-frame">%s<figcaption class="reel-cap">%s</figcaption></figure>'
            '<div class="shots">%s</div>' % (top, video, e(r["cap"]), figs_html(shots[1:])))


def figs_html(shots):
    return "".join('<figure class="frame"><a href="%s">%s</a><figcaption>%s</figcaption></figure>'
                   % (e(full_src(s)), picture(s), e(s.get("cap", ""))) for s in shots)


def shot_index(app):
    """Shot metadata by id, from the app's catalog and any shot groups."""
    found = {}
    for shot in app.get("shots") or []:
        found[shot["id"]] = shot
    for group in app.get("shotGroups") or []:
        for shot in group.get("shots") or []:
            found.setdefault(shot["id"], shot)
    return found


def features_html(app, feat_cls):
    """Feature cards. A third feature value names a shot to show in that card.
    Consecutive pictured cards share one stack so the photo can sit beside the copy."""
    shots = shot_index(app)
    chunks, grid, units = [], [], []

    def flush_grid():
        if grid:
            chunks.append('<div class="grid">%s</div>' % "".join(grid))
            grid.clear()

    def flush_units():
        if units:
            chunks.append('<div class="unit-feats">%s</div>' % "".join(units))
            units.clear()

    for feat in app["features"]:
        title, text = feat[0], feat[1]
        shot_id = feat[2] if len(feat) > 2 else None
        extra = feat_cls.get(title, " kpr-more" if feat_cls else "")
        if shot_id:
            flush_grid()
            shot = shots[shot_id]
            units.append(
                '<div class="feat feat-unit%s"><figure class="frame feat-shot"><a href="%s">%s</a></figure>'
                '<div class="feat-copy"><b>%s</b><p>%s</p></div></div>'
                % (extra, e(full_src(shot)), picture(shot), e(title), e(text)))
        else:
            flush_units()
            grid.append('<div class="feat%s"><b>%s</b><p>%s</p></div>' % (extra, e(title), e(text)))
    flush_grid()
    flush_units()
    return "".join(chunks)


def stack_hero(app):
    """Page-only full-stack still, then the muted teaser. The apps-list cover stays the TV shot."""
    hero = app["hero"]
    cap = hero.get("cap", "FULL STACK · POWERED ON")
    return (
        '<figure class="frame hero-shot hero-still stack-hero"><a href="%s">%s</a>'
        '<figcaption>%s</figcaption></figure>'
        '<figure class="frame reel-frame"><div class="reel-stage">'
        '<video class="reel" width="1280" height="720" poster="img/stack-teaser-poster.webp" '
        'autoplay muted loop playsinline webkit-playsinline preload="metadata" disablepictureinpicture '
        'aria-label="KarPage Stack teaser: the six-unit hi-fi tower, with its score.">'
        '<source src="media/stack-teaser.mp4" type="video/mp4"></video>'
        '<button class="reel-mute" type="button" aria-pressed="false" aria-label="Unmute teaser">'
        '<svg class="reel-mute-off" viewBox="0 0 24 24" aria-hidden="true" focusable="false">'
        '<path d="M4 9h3.2L12 5.4v13.2L7.2 15H4z" fill="currentColor"/>'
        '<path d="M15.2 9.2 20 14M20 9.2 15.2 14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square"/>'
        '</svg>'
        '<svg class="reel-mute-on" viewBox="0 0 24 24" aria-hidden="true" focusable="false">'
        '<path d="M4 9h3.2L12 5.4v13.2L7.2 15H4z" fill="currentColor"/>'
        '<path d="M15.4 8.6a4.2 4.2 0 0 1 0 6.8M17.8 6.4a7.2 7.2 0 0 1 0 11.2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square"/>'
        '</svg></button></div>'
        '<figcaption class="reel-cap">KarPage Stack teaser · 15 seconds · unmute to hear the score</figcaption></figure>'
        % (e(full_src(hero)), picture(hero, True), e(cap))
    )


def stack_builder():
    units = (
        ("1", "vt-m5", "TV", "VT-M5", True),
        ("2", "st-m5", "RADIO", "ST-M5", True),
        ("3", "ge-m5", "EQUALIZER", "GE-M5", False),
        ("4", "ta-m5", "AMP", "TA-M5", True),
        ("5", "tc-m5", "CASSETTE", "TC-M5", False),
        ("6", "sl-m5", "RECORD PLAYER", "SL-M5", True),
    )
    plates = (
        ("vt-m5", 409, False),
        ("st-m5", 260, False),
        ("ge-m5", 316, True),
        ("ta-m5", 517, False),
        ("tc-m5", 388, True),
        ("sl-m5", 488, False),
    )
    imgs = "".join(
        '<img data-unit="%s" src="img/stack-build/%s.webp" alt="" width="1080" height="%d"%s>'
        % (uid, uid, h, " hidden" if hidden else "")
        for uid, h, hidden in plates
    )
    keys = "".join(
        '<button type="button" data-unit="%s" aria-pressed="%s"><kbd>%s</kbd><span>%s<small>%s</small></span></button>'
        % (uid, "true" if on else "false", key, name, code)
        for key, uid, name, code, on in units
    )
    return (
        '<div class="stack-build" id="stack-build" tabindex="0" data-start="vt-m5 st-m5 ta-m5 sl-m5" aria-label="Stack builder">'
        '<div class="stack-build-stage"><div class="stack-build-rack">%s'
        '<img class="stack-build-shelf" src="img/stack-build/credenza.webp" alt="" width="1400" height="265">'
        '</div></div>'
        '<div class="stack-build-panel">'
        '<div class="stack-build-keys">%s</div>'
        '<button class="stack-build-reset" type="button">RESET</button>'
        '<p class="stack-build-note">Units stack in the order you add them. Any unit can sit in any slot, and the record player stays on top. Press a key again to take that unit off, down to an empty shelf. 1–6 work while this builder is on screen.</p>'
        '<p class="stack-build-live" aria-live="polite"></p></div></div>'
        % (imgs, keys)
    )


STACK_CREDITS = (
    'Archivo is copyright The Archivo Project Authors and used under the <a href="https://openfontlicense.org" target="_blank" rel="noopener noreferrer">SIL Open Font License 1.1</a>.',
    'IBM Plex Mono is copyright IBM Corp. and used under the <a href="https://openfontlicense.org" target="_blank" rel="noopener noreferrer">SIL Open Font License 1.1</a>.',
    'DSEG is copyright keshikan and used under the <a href="https://openfontlicense.org" target="_blank" rel="noopener noreferrer">SIL Open Font License 1.1</a>.',
    'hls.js is used under the <a href="https://www.apache.org/licenses/LICENSE-2.0" target="_blank" rel="noopener noreferrer">Apache License 2.0</a>.',
    'Station names and stream addresses come from the public <a href="https://www.radio-browser.info" target="_blank" rel="noopener noreferrer">radio-browser.info</a> directory. Console weather comes from <a href="https://open-meteo.com" target="_blank" rel="noopener noreferrer">Open-Meteo</a>. Record and tape titles come from YouTube. Live channel status comes from Twitch.',
)


def page(app, apps):
    sec = []
    n = 0

    def section(id_, title, body, pre=""):
        nonlocal n
        n += 1
        sec.append('<section id="%s"><h2><span>%02d</span> %s%s</h2>%s</section>' % (id_, n, pre, e(title), body))

    nav = []
    shots = app["shots"]
    if media_top(app):
        hero_media = reel(app)
    elif app.get("slug") == "karpage-stack" and shots:
        hero_media = stack_hero(app)
    elif shots:
        s = shots[0]
        cls = "frame hero-shot phone" if app.get("frame") == "phone" else "frame hero-shot"
        hero_media = '<figure class="%s"><a href="%s">%s</a></figure>' % (cls, e(full_src(s)), picture(s, True))
    elif app.get("window"):
        hero_media = '<figure class="frame hero-shot winbox">%s</figure>' % app_window(app, "hero")
    else:
        hero_media = '<figure class="frame hero-shot">%s</figure>' % placeholder(app)

    feat_cls = {"UNIT-07 OLIVE": " kpr-u07", "UNIT-08 TITANIUM": " kpr-u08", "MODE TOGGLE": " kpr-mode"} if app.get("slug") == "kp-radio" else {}
    section("features", "FEATURES", features_html(app, feat_cls))
    nav.append(("features", "FEATURES"))
    if app.get("labs"):
        title, text = app["labs"]
        section("labs", "KARPAGE LABS", '<div class="feat"><b>%s</b><p>%s</p></div>' % (e(title), e(text)))
        nav.append(("labs", "LABS"))
    if app.get("gallery"):
        figs = "".join('<figure class="frame"><a href="%s"><img src="img/%s.webp" srcset="img/%s.webp 1x, img/%s-2x.webp 2x" alt="%s" width="%d" height="%d" decoding="async" loading="lazy"></a><figcaption>%s</figcaption></figure>'
                       % (e(full_src(s)), s["id"], s["id"], s["id"], e(s["alt"]), s["w"], s["h"], e(s["cap"])) for s in app["gallery"])
        section("screenshots", "SCREENSHOTS", '<div class="gallery g4">%s</div>' % figs)
        nav.append(("screenshots", "SCREENSHOTS"))
    if app.get("related"):
        r = app["related"]
        section("omarchy", r[0], '<a class="feat link" href="/%s"><b>KAR PAGE LAUNCHER →</b><p>%s</p></a>' % (e(r[2]), e(r[1])),
                glyph("omarchy"))
        nav.append(("omarchy", r[0]))
    if app.get("slug") == "karpage-stack":
        section("build", "BUILD THE STACK", stack_builder())
        nav.append(("build", "BUILD"))
    if app.get("pwa"):
        w = app["pwa"]

        def step_row(steps):
            # Each step is a key-cap chip: [icon] label, or a text-only cap for the final button.
            lis = []
            for ic, label in steps:
                if ic:
                    lis.append('<li><span class="cap">%s</span><span class="cap-l">%s</span></li>' % (UI_ICONS[ic], e(label)))
                else:
                    lis.append('<li><span class="cap cap-t">%s</span></li>' % e(label))
            return '<ol class="isteps">%s</ol>' % "".join(lis)

        def os_mark(c):
            if c.get("glyph"):
                return glyph(c["glyph"])
            return '<span class="osb">%s</span>' % e(c["badge"])

        cards = "".join('<div class="feat icard"><b>%s%s</b>%s</div>' % (os_mark(c), e(c["title"]), step_row(c["steps"]))
                        for c in w["cards"])
        d = w["desktop"]
        desk = '<div class="feat icard idesk"><b>%s</b>%s</div>' % (e(d["title"]), step_row(d["steps"]))
        open_href = (app.get("open") or ["OPEN KARPAGE.APP", "https://karpage.app/"])[1]
        open_label = (app.get("open") or ["OPEN KARPAGE.APP", "https://karpage.app/"])[0]
        note = e(w["note"])
        for token in ("karpage.app", "/radio/", "/radio"):
            if token in w["note"]:
                note = note.replace(e(token), '<a href="%s" target="_blank" rel="noopener noreferrer">%s</a>' % (e(open_href), e(token)), 1)
                break
        btn = '<a class="btn-open" href="%s" target="_blank" rel="noopener noreferrer">%s <i aria-hidden="true">↗</i></a>' % (e(open_href), e(open_label))
        section("install", "INSTALL", '<div class="igrid">%s</div>%s<p class="note">%s</p>%s' % (cards, desk, note, btn))
        nav.append(("install", "INSTALL"))
    rest = [] if media_top(app) else shots[1:]
    # shotGroups is optional. Absent, the flat gallery below is unchanged.
    # layout "phones" is the g4 phone grid at the shot's own ratio; "stack" is one full-width column.
    groups = app.get("shotGroups") or []
    if groups:
        for g in groups:
            layout = g.get("layout") or ""
            if layout == "phones":
                cls = "gallery g4 nat"
            elif layout == "stack":
                cls = "gallery stack"
            else:
                cls = "gallery"
            shot_cls = {"kpr-u07-live": " kpr-s1", "kpr-u07-standby": " kpr-s2", "kpr-u08-live": " kpr-s3", "kpr-u08-stations": " kpr-s4"} if app.get("slug") == "kp-radio" else {}
            figs = "".join('<figure class="frame%s"><a href="%s">%s</a><figcaption>%s</figcaption></figure>'
                           % (shot_cls.get(s["id"], ""), e(full_src(s)), picture(s), e(s.get("cap", ""))) for s in g["shots"])
            section(g["id"], g["title"], '<div class="%s">%s</div>' % (cls, figs))
            nav.append((g["id"], g["title"]))
    elif rest:
        figs = "".join('<figure class="frame"><a href="%s">%s</a><figcaption>%s</figcaption></figure>'
                       % (e(full_src(s)), picture(s), e(s.get("cap", ""))) for s in rest)
        section("gallery", "GALLERY", '<div class="gallery%s">%s</div>' % (" g3" if len(rest) == 3 else "", figs))
        nav.append(("gallery", "GALLERY"))
    if app.get("chips"):
        c = app["chips"]
        section("sites", c["title"], '<ul class="chips">%s</ul><p class="note">%s</p>'
                % ("".join("<li>%s</li>" % e(x) for x in c["items"]), e(c["note"])))
    if app.get("install"):
        body = "".join(code_tile(i, l, c, install_detail(app) if i == 0 else "") for i, (l, c) in enumerate(app["install"]))
        if app.get("installNote"):
            body += '<p class="note">%s</p>' % e(app["installNote"])
        section("install", "INSTALL", body)
        nav.append(("install", "INSTALL"))
    elif app.get("soon"):
        section("status", "STATUS", '<div class="feat soon"><b>COMING SOON</b><p>%s</p></div>' % e(app["soon"]))
        nav.append(("status", "STATUS"))
    if app.get("fine") or app.get("inspiration"):
        credit = ""
        if app.get("inspiration"):
            title, url, handle, profile = app["inspiration"]
            credit = '<p>Inspired by <a href="%s" rel="noopener">%s</a>. Credit: bjarneo (<a href="%s" rel="noopener">%s</a>).</p>' % (e(url), e(title), e(profile), e(handle))
        notes = "".join("<p>%s</p>" % p for p in STACK_CREDITS) if app.get("slug") == "karpage-stack" else "".join("<p>%s</p>" % e(f) for f in app.get("fine", []))
        section("credits", "CREDITS" if app.get("slug") == "karpage-stack" else "CREDITS · NOTES", '<div class="fine">%s%s</div>' % (credit, notes))
        nav.append(("credits", "CREDITS"))

    # board "index" keeps a new app on the home board and its own page only.
    # A page lists it in MORE APPS when `peers` names it, so the other app pages stay as they are.
    def in_more(other):
        if other is app:
            return False
        if other.get("board") == "index":
            return other["slug"] in (app.get("peers") or [])
        return True

    others = "".join('<li><a href="/%s">%s<span>%s</span></a></li>' % (e(a["slug"]), mark(a), e(a["name"]))
                     for a in apps if in_more(a))
    seo = app["seo"]
    if app.get("embed"):
        hero = ('<section class="hero hero-live">\n<div class="title-row">%s<h1>%s</h1>%s</div>\n<p class="live-sub">%s</p>\n<p class="live-desc">%s</p>\n%s\n</section>'
                % (mark(app, "mark big"), e(app["name"]), status_badge(app), e(app["tagline"]), e(app["embedLine"]), live(app)))
    else:
        hero = """<section class="hero">
<p class="tag">%s</p>
<div class="title-row">%s<h1>%s</h1>%s</div>
<p class="tagline">%s</p>
<p class="lede">%s</p>
<p class="keys" aria-hidden="true"><span class="kg"><kbd data-key="ArrowLeft">←</kbd><kbd data-key="ArrowUp">↑</kbd><kbd data-key="ArrowDown">↓</kbd><kbd data-key="ArrowRight">→</kbd><em>move</em></span><span class="kg ks"><span class="ksw"><kbd class="w ent" data-key="Enter"><svg class="kl" viewBox="0 0 84 28" preserveAspectRatio="none" focusable="false"><path d="M.5 .5H83.5V27.5H16.5V15.5H.5Z"/></svg><span>↲ ENTER</span></kbd><kbd class="w spc" data-key=" "><span>SPACE</span></kbd></span><em>open</em></span><span class="kg"><kbd class="w" data-key="Escape">ESC</kbd><em>back</em></span><span class="kg"><kbd class="w" data-key="Shift">⇧</kbd><kbd data-key="?">?</kbd><em>keys</em></span></p>
%s
%s
</section>""" % (tag_html(app["tag"]), mark(app, "mark big"), e(app["name"]), status_badge(app), e(app["tagline"]), e(app["lede"]),
                 *((hero_media, actions(app)) if media_top(app) else (actions(app), hero_media)))
    body_cls = "app kpr-page" if app.get("slug") == "kp-radio" else "app stack-page" if app.get("slug") == "karpage-stack" else "app"
    stack_page = app.get("slug") == "karpage-stack"
    return head(seo["title"], seo["description"], seo["keywords"], "/" + app["slug"], og_image(app),
                og_image_meta(app),
                csp=STACK_CSP if stack_page else CSP,
                apple_touch="/stack/icons/apple-touch-icon-180.png?v=1103" if stack_page else "apple-touch-icon.png",
                apple_touch_sizes="180x180" if stack_page else "",
                manifest="/stack/manifest.webmanifest" if stack_page else "site.webmanifest",
                install_meta=STACK_INSTALL_META if stack_page else "") + """<body class="%s">
<a class="skip" href="#top">Skip to content</a>
<header class="bar">
<a class="brand" href="/"><span class="back" aria-hidden="true">←</span> KAR PAGE APPS</a>
<nav aria-label="Sections">%s</nav>
</header>
%s
<main id="top" class="wrap" tabindex="-1">
%s
%s
<section class="more"><h2><span>›</span> MORE APPS</h2><ul class="others">%s</ul></section>
</main>
""" % (body_cls, "".join('<a href="#%s">%s</a>' % (i, t) for i, t in nav), launch_dock(app), hero, "\n".join(sec), others) + FOOT_APP + (
        '\n<script src="stack-builder.js"></script>' if app.get("slug") == "karpage-stack" else "")


def seat_board(html):
    """Inner pages: seat the hero title as chip U1 and the subtitle and description as chip U2 (the home
    motherboard, board.js), and load board.js. This is the markup the hand-edited pages carry since #69."""
    html = re.sub(
        r'(<section class="hero(?: hero-live)?">\n)((?:<p class="tag">.*?</p>\n)?<div class="title-row">.*?</div>)\n'
        r'(<p class="(?:tagline|live-sub)">.*?</p>)\n(<p class="(?:lede|live-desc)">.*?</p>)\n',
        lambda m: '%s<div class="ic-stack"><div class="ic1">%s</div><div class="ic-tie" aria-hidden="true"></div>'
                  '<div class="ic2">%s%s</div></div>\n' % (m.group(1), m.group(2).replace('\n', ''), m.group(3), m.group(4)),
        html.replace('">\n<p class="tag">', '">\n<p class="tag">'), count=1, flags=re.S)
    return html.replace('<script src="site.js"></script>', '<script src="board.js" defer></script>\n<script src="site.js"></script>', 1)


# Progress scale for site/in-progress.json (keep in README too):
# 0 not started, 2 planning, 10 backend in progress, 30 backend done,
# 50 design approved, 75 front end built, 90 in review, 100 live.
PROGRESS_STEPS = {0, 2, 10, 30, 50, 75, 90, 100}


def north_star_scores():
    path = ROOT / "data" / "north-star.json"
    if not path.exists():
        return {}
    data = json.loads(path.read_text())
    out = {}
    for app in data.get("apps", []):
        if app.get("id") is None:
            continue
        out[app["id"]] = int(app["northStar"])
    return out


def in_progress_page():
    data = json.loads((ROOT / "in-progress.json").read_text())
    stars = north_star_scores()
    tiles = []
    for i, p in enumerate(data["projects"], 1):
        progress = int(stars.get(p.get("id"), p["progress"]))
        if p.get("id") not in stars and progress not in PROGRESS_STEPS:
            raise SystemExit("in-progress.json: %s progress %s is not on the scale" % (p.get("id"), progress))
        href = (p.get("link") or "").strip()
        if href and not href.startswith("https://"):
            raise SystemExit("in-progress.json: %s link must be a public https URL" % p.get("id"))
        shown = str(progress) if progress >= 100 else "%02d" % progress
        ghost = "8" * len(shown)
        inner = (
            '<div class="tile-bar"><span class="num">%02d</span><span class="tile-path">~/%s</span>'
            '<span class="badge s-coming-soon">COMING SOON</span></div>'
            '<div class="tile-shot"><div class="placeholder ip-readout" role="img" aria-label="%s, %d percent complete">'
            '<span class="ip-cluster"><span class="ip-pct" data-g="%s">%s</span><span class="ip-unit">%%</span></span>'
            '</div></div>'
            '<div class="tile-body"><h2>%s</h2><p>%s</p><code class="tile-meta">updated %s</code></div>'
            % (i, e(p["id"]), e(p["name"]), progress, ghost, shown, e(p["name"]), e(p["status"]), e(p["updated"]))
        )
        if href:
            tiles.append('<li><a class="tile ip-tile" href="%s" rel="noopener noreferrer" target="_blank">%s</a></li>' % (e(href), inner))
        else:
            tiles.append('<li><div class="tile ip-tile">%s</div></li>' % inner)
    title = "In progress"
    desc = "Open projects on Kar Page Apps, with completion from the public progress scale."
    html = head(title, desc, "Kar Page Apps, in progress, MC Cockpit", "/in-progress", "")
    html = html.replace(
        '<link rel="preload" href="fonts/ShareTechMono-Regular.woff2" as="font" type="font/woff2" crossorigin>',
        '<link rel="preload" href="fonts/ShareTechMono-Regular.woff2" as="font" type="font/woff2" crossorigin>\n'
        '<link rel="preload" href="fonts/DSEG7Classic-Digits.woff2" as="font" type="font/woff2" crossorigin>')
    return html + """<body class="app ip-page">
<a class="skip" href="#top">Skip to content</a>
<header class="bar">
<a class="brand" href="/"><span class="back" aria-hidden="true">←</span> KAR PAGE APPS</a>
<nav aria-label="Sections"><a href="/">APPS</a><a href="/in-progress">IN PROGRESS</a></nav>
</header>
<main id="top" class="wrap" tabindex="-1">
<h1>In progress</h1>
<p class="ip-lede">Open projects and how far along they are.</p>
<ul class="tiles" id="in-progress-grid">
%s
</ul>
</main>
""" % "\n".join(tiles) + FOOT_HOME.replace('<script src="site.js"></script>',
        '<script src="board.js" defer></script>\n<script src="site.js"></script>')


def main():
    apps = json.loads((ROOT / "apps.json").read_text())["apps"]
    # Images are not draggable out of the page (save deterrence only; screenshots can't be blocked).
    nodrag = lambda h: h.replace("<img ", '<img draggable="false" ')
    home = ROOT / "index.html"
    # The home page is hand-made now (circuit-trace board); never overwrite it.
    if home.exists() and "hand-made home board" in home.read_text():
        print("skip index.html: hand-made home board")
    else:
        home.write_text(nodrag(index(apps)))
    for a in apps:
        (ROOT / (a["slug"] + ".html")).write_text(nodrag(seat_board(page(a, apps))))
    (ROOT / "in-progress.html").write_text(in_progress_page())
    # Live motherboard is home-only. Edit site/board.src.js, then tools/minify-board.sh
    # to refresh the shipped site/board.js. Generated pages stay on site.js.
    src, js = ROOT / "board.src.js", ROOT / "board.js"
    if not src.is_file() or not js.is_file():
        raise SystemExit("site/board.src.js or site/board.js missing")
    if js.stat().st_size >= src.stat().st_size:
        raise SystemExit("site/board.js must be the minified build of board.src.js (run tools/minify-board.sh)")
    if 'src="board.js"' not in home.read_text():
        raise SystemExit("index.html must load board.js")
    if "board.src.js" in home.read_text():
        raise SystemExit("index.html must load the minified board.js, not board.src.js")
    urls = [BASE + "/", BASE + "/in-progress"] + [BASE + "/" + a["slug"] for a in apps] + [BASE + "/arcade"]
    (ROOT / "site.webmanifest").write_text(json.dumps(MANIFEST, indent=2) + "\n")
    (ROOT / "sitemap.xml").write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n%s\n</urlset>\n'
                                      % "\n".join("<url><loc>%s</loc></url>" % u for u in urls))


if __name__ == "__main__":
    main()
