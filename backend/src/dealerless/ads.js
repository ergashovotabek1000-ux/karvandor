// Regional ads: a shop sees only active, in-date ads targeted at its region.
const tashkentDate = now => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent' }).format(now);

function adsForShop(ads, shop, now) {
  const today = tashkentDate(now);
  return ads.filter(a => a.active && a.starts_on <= today && today <= a.ends_on && (a.regions || []).includes(shop.region));
}

module.exports = { adsForShop, tashkentDate };
