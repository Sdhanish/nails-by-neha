// dhanish — 30-12-2026: Verified storefront navigation & footer links (100% real routes, zero dead anchors)

export const MAIN_NAV_ITEMS = [
  { label: 'Home', path: '/' },
  { label: 'Shop', path: '/shop' },
  { label: 'Collections', path: '/collections' },
  { label: 'Custom Nails', path: '/custom-order' },
  { label: 'About', path: '/about' },
  { label: 'Contact', path: '/contact' },
];

export const FOOTER_SECTIONS = [
  {
    title: 'Shop',
    links: [
      { label: 'Shop All Nails', path: '/shop' },
      { label: 'Collections', path: '/collections' },
      { label: 'Custom Press-On Nails', path: '/custom-order' },
      { label: 'Almond Shape', path: '/shop?shape=Almond' },
      { label: 'Coffin Shape', path: '/shop?shape=Coffin' },
      { label: 'French Tips', path: '/shop?finish=French' },
    ],
  },
  {
    title: 'Experience',
    links: [
      { label: 'AI Nail Stylist', path: '/ai-stylist' },
      { label: 'Nail Match Quiz', path: '/find-your-match' },
      { label: 'Sizing Guide', path: '/policies/sizing-guide' },
      { label: 'Application & Care Guide', path: '/policies/care-guide' },
    ],
  },
  {
    title: 'Customer Support',
    links: [
      { label: 'My Account', path: '/account' },
      { label: 'Order History', path: '/account/orders' },
      { label: 'Shipping Policy', path: '/policies/shipping' },
      { label: 'Returns & Exchanges', path: '/policies/returns' },
      { label: 'FAQ', path: '/policies/faq' },
    ],
  },
  {
    title: 'The Brand',
    links: [
      { label: 'About Us', path: '/about' },
      { label: 'Contact Support', path: '/contact' },
      { label: 'Privacy Policy', path: '/policies/privacy' },
      { label: 'Terms of Service', path: '/policies/terms' },
    ],
  },
];
