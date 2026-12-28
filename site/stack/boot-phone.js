// Phone layout gate, same test as KP Radio: the short side decides, so landscape phones stay mobile.
if (Math.min(innerWidth, innerHeight) <= 520) document.documentElement.dataset.layout = 'mobile';
