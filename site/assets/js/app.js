/* El-Ghazaly shop — shared client code (no framework, no build step) */
(function () {
  'use strict';

  function url(p) { return '/' + String(p).replace(/^\/+/, ''); }

  var CONFIG = {
    whatsapp: '201000000000',            // ← shop WhatsApp in international format, digits only
    feedUrl: 'https://el-ghazaly-admin.pages.dev/data/store-products.json',  // dashboard-added products; '' disables
    orderEndpoint: '/api/order',          // same-origin function that posts to the Apps Script web app
    trackEndpoint: 'https://el-ghazaly-admin.pages.dev/api/track',           // order status, owned by the dashboard
    welcomeEndpoint: '/api/welcome',               // welcome discount: one code per email address
    welcomeDelay: 4500,                            // ms after the page settles before the popup shows
    couponEndpoint: '/api/coupon',                 // the dashboard answers first; the store's own welcome codes fall back to D1
    couponRedeemEndpoint: '/api/coupon/redeem',    // mark a coupon used after a real order
    orderToken: 'elghazaly-site-2026',   // shared token checked by the Apps Script
    currency: { ar: 'ج.م', en: 'EGP' },
    // ------------------------------------------------------------------ courier
    // Rates read from Bosta's own pricing table, https://bosta.co/ar-eg/pricing
    // (18 Dec 2026). Bosta publishes DELIVERY per zone EXCLUDING 14% VAT:
    //   القاهرة 102 | الأسكندرية 108 | الدلتا والقناة 116 | الصعيد والبحر الأحمر 147
    // The shop charges the VAT-inclusive figure rounded up to the next 9-ending
    // price, so the customer never pays less than Bosta bills the shop:
    //   102 x 1.14 = 116.28 -> 119
    //   108 x 1.14 = 123.12 -> 129
    //   116 x 1.14 = 132.24 -> 139
    //   147 x 1.14 = 167.58 -> 169
    // Bosta's table has four zones only and no size surcharge: light parcels
    // (207-252) and heavy parcels (595-1045) are separate services, not add-ons.
    // Governorates Bosta does not publish (مطروح / الساحل الشمالي، سيناء،
    // الوادي الجديد) are mapped to the nearest published zone below.
    shipping: {
      vat: 0.14,
      vatIncluded: true,
      source: 'https://bosta.co/ar-eg/pricing',
      zones: [
        { key: 'cairo', ar: 'القاهرة والجيزة', en: 'Cairo & Giza' },
        { key: 'alex', ar: 'الإسكندرية', en: 'Alexandria' },
        { key: 'delta', ar: 'الدلتا ومدن القناة', en: 'Delta & Canal cities' },
        { key: 'upper', ar: 'الصعيد والبحر الأحمر', en: 'Upper Egypt & Red Sea' }
      ],
      rows: [
        { key: 'bosta_parcel', ar: 'توصيل بوسطة (طرد صغير أو متوسط)', en: 'Bosta delivery (small or medium parcel)',
          rates: { cairo: 119, alex: 129, delta: 139, upper: 169 },
          bosta: { cairo: 102, alex: 108, delta: 116, upper: 147 } }
      ],
      defaultRow: 'bosta_parcel',
      defaultGov: 'dakahliya'
    },
    // ---------------------------------------------------------------- discount
    // One rule: on a subtotal of 2,000 EGP or more, take a flat 200 EGP off.
    // (his words: «خصم 200 جنيه علي الاوردر 2000 ما يعادل 20%» — flat 200, not 20%.)
    discount: { threshold: 2000, amount: 200 },
    governorates: [
      { key: 'cairo', ar: 'القاهرة', en: 'Cairo', zone: 'cairo' },
      { key: 'giza', ar: 'الجيزة', en: 'Giza', zone: 'cairo' },
      { key: 'alexandria', ar: 'الإسكندرية', en: 'Alexandria', zone: 'alex' },
      { key: 'matrouh', ar: 'مطروح', en: 'Matrouh', zone: 'alex' },
      { key: 'qalyubia', ar: 'القليوبية', en: 'Qalyubia', zone: 'delta' },
      { key: 'sharqia', ar: 'الشرقية', en: 'Sharqia', zone: 'delta' },
      { key: 'dakahliya', ar: 'الدقهلية', en: 'Dakahliya', zone: 'delta' },
      { key: 'gharbia', ar: 'الغربية', en: 'Gharbia', zone: 'delta' },
      { key: 'monufia', ar: 'المنوفية', en: 'Monufia', zone: 'delta' },
      { key: 'kafrelsheikh', ar: 'كفر الشيخ', en: 'Kafr El Sheikh', zone: 'delta' },
      { key: 'beheira', ar: 'البحيرة', en: 'Beheira', zone: 'delta' },
      { key: 'damietta', ar: 'دمياط', en: 'Damietta', zone: 'delta' },
      { key: 'portsaid', ar: 'بورسعيد', en: 'Port Said', zone: 'delta' },
      { key: 'ismailia', ar: 'الإسماعيلية', en: 'Ismailia', zone: 'delta' },
      { key: 'suez', ar: 'السويس', en: 'Suez', zone: 'delta' },
      { key: 'northsinai', ar: 'شمال سيناء', en: 'North Sinai', zone: 'delta' },
      { key: 'southsinai', ar: 'جنوب سيناء', en: 'South Sinai', zone: 'delta' },
      { key: 'fayoum', ar: 'الفيوم', en: 'Fayoum', zone: 'upper' },
      { key: 'benisuef', ar: 'بني سويف', en: 'Beni Suef', zone: 'upper' },
      { key: 'minya', ar: 'المنيا', en: 'Minya', zone: 'upper' },
      { key: 'assiut', ar: 'أسيوط', en: 'Assiut', zone: 'upper' },
      { key: 'sohag', ar: 'سوهاج', en: 'Sohag', zone: 'upper' },
      { key: 'qena', ar: 'قنا', en: 'Qena', zone: 'upper' },
      { key: 'luxor', ar: 'الأقصر', en: 'Luxor', zone: 'upper' },
      { key: 'aswan', ar: 'أسوان', en: 'Aswan', zone: 'upper' },
      { key: 'newvalley', ar: 'الوادي الجديد', en: 'New Valley', zone: 'upper' },
      { key: 'redsea', ar: 'البحر الأحمر', en: 'Red Sea', zone: 'upper' }
    ]
  };
  window.GZ_CONFIG = CONFIG;

  /* ------------------------------------------------------------------ i18n */
  var T = {
    ar: {
      shop: 'الغزالي', tagline: 'ملابس نسائية كاجوال — المنصورة',
      search_ph: 'ابحثي عن فستان، بلوزة، عباية…',
      home: 'الرئيسية', shop_nav: 'المتجر', favorites: 'المفضلة', cart: 'السلة',
      new_arrivals: 'وصل حديثًا', you_may_like: 'ممكن يعجبك', view_all: 'شوفي الكل',
      hero_eyebrow: 'مجموعة جديدة', hero_title: 'كاجوال نسائي يليق بكل يوم',
      hero_text: 'قطع مريحة بخامات تتحرك معاك، مقاسات من S لـ XXL وأسعار على قد الإيد — من المنصورة لكل محافظات مصر.',
      hero_cta: 'تسوّقي المجموعة',
      trust_1: 'خامات مختارة', trust_1s: 'قطن وكتان ودنيم',
      trust_2: 'مقاسات S–XXL', trust_2s: 'قصة واحدة ثابتة',
      trust_3: 'دفع عند الاستلام', trust_3s: 'توصيل لكل مصر',
      categories: 'الأقسام', products: 'منتج', results_for: 'نتائج البحث عن',
      filters: 'فلتر', sort: 'ترتيب', sort_new: 'الأحدث', sort_price_asc: 'السعر: من الأقل',
      sort_price_desc: 'السعر: من الأعلى', sort_rating: 'الأعلى تقييمًا', sort_popular: 'الأكثر مبيعًا',
      filter_cat: 'القسم', filter_size: 'المقاس', filter_colour: 'اللون', filter_price: 'السعر',
      apply: 'اعرضي النتائج', reset: 'مسح', clear_all: 'مسح الكل', showing: 'بيظهر',
      load_more: 'اعرضي المزيد', no_results: 'مفيش نتائج مطابقة', no_results_sub: 'جرّبي تشيلي فلتر أو تدوري بكلمة تانية.',
      empty_cart: 'السلة فاضية', empty_cart_sub: 'لسه مضفتيش حاجة. ابدئي من وصل حديثًا.',
      empty_fav: 'مفيش حاجة في المفضلة', empty_fav_sub: 'دوسي على القلب في أي منتج وهتلاقيه هنا.',
      start_shopping: 'ابدئي التسوق', browse: 'شوفي المتجر',
      add_to_cart: 'أضيفي للسلة', buy_now: 'اشتري الآن', added: 'اتضافت للسلة',
      in_cart: 'في السلة', out_of_stock: 'خلص', size: 'المقاس', colour: 'اللون', product_code: 'كود المنتج',
      size_guide: 'دليل المقاسات', description: 'الوصف', details: 'تفاصيل', shipping_returns: 'الشحن والاسترجاع',
      shipping_text: 'الشحن بيتحسب عند إتمام الأوردر حسب المحافظة، عن طريق بوسطة (شامل ضريبة القيمة المضافة). الاستبدال خلال ١٤ يوم بشرط عدم الاستخدام.',
      select_size: 'اختاري المقاس الأول', select_colour: 'اختاري اللون',
      reviews: 'تقييم', review: 'تقييم', sold: 'عملية بيع',
      related: 'ممكن يعجبك كمان', back: 'رجوع',
      cart_title: 'سلة المشتريات', order_summary: 'ملخص الأوردر',
      subtotal: 'المجموع الفرعي', discount: 'الخصم', order_discount: 'خصم الأوردر', delivery_fee: 'الشحن', total: 'الإجمالي', free: 'مجاني',
      checkout: 'إتمام الأوردر', continue_shopping: 'كمّلي التسوق', remove: 'إزالة',
      checkout_title: 'إتمام الأوردر', contact_details: 'بيانات التوصيل',
      name: 'الاسم بالكامل', phone: 'رقم الموبايل', address: 'العنوان بالتفصيل', city: 'المنطقة',
      notes: 'ملاحظات (اختياري)',
      area: 'الحي / المنطقة',
      phone2: 'رقم موبايل تاني (اختياري)',
      sec_contact: 'بيانات التواصل',
      sec_address: 'عنوان التوصيل',
      sec_delivery: 'التوصيل',
      city: 'المدينة / المركز',
      street: 'الشارع',
      building: 'رقم العمارة',
      floor: 'الدور (اختياري)',
      apartment: 'الشقة (اختياري)',
      landmark: 'علامة مميزة قريبة (اختياري)',
      delivery_time: 'وقت التوصيل المفضل',
      t_any: 'أي وقت',
      t_morning: 'صباحًا (٩ص – ٢م)',
      t_afternoon: 'بعد الظهر (٢م – ٦م)',
      t_evening: 'مساءً (٦م – ١٠م)',
 cod: 'الدفع كاش عند الاستلام',
      cod_note: 'الدفع كاش للمندوب عند استلام الأوردر. مش بنطلب بيانات كارت.',
      place_order: 'تأكيد الأوردر', placing: 'بيتم تسجيل الأوردر…',
      required: 'الحقل ده مطلوب', phone_invalid: 'اكتبي رقم موبايل مصري صحيح (مثال: 01012345678)',
      name_short: 'اكتبي الاسم كامل', address_short: 'اكتبي العنوان بالتفصيل أكتر',
      order_ok: 'تم تسجيل أوردرك', order_ok_sub: 'هنكلمك على الموبايل لتأكيد التوصيل.',
      order_id: 'رقم الأوردر', order_fail: 'الأوردر ماتسجلش',
      order_fail_sub: 'في مشكلة في الاتصال. من فضلك جرّبي تاني، أو كلّمينا على واتساب أو على رقم المحل.',
      retry: 'جرّبي تاني', send_whatsapp: 'أرسلي الأوردر على واتساب',
      wa_note: 'لو الأوردر اتسجل، مش محتاجة تبعتيه على واتساب. الزرار ده للتأكيد فقط.',
      items: 'القطع', payment: 'الدفع', cash: 'كاش عند الاستلام',
      footer_about: 'محل ملابس نسائية كاجوال في المنصورة، بنختار القطع واحدة واحدة ونسعّرها على قد الإيد.',
      footer_links: 'روابط', footer_contact: 'تواصل', address_line: 'المنصورة — شارع الجلاء',
      ftr_shop: 'المتجر', ftr_service: 'خدمة العملاء', ftr_contact: 'تواصل معنا', ftr_pay: 'طرق الدفع المتاحة',
      ftr_shipping: 'الشحن والتوصيل', ftr_returns: 'الاستبدال والاسترجاع', ftr_faq: 'الأسئلة الشائعة',
      ftr_privacy: 'سياسة الخصوصية', track_order: 'تتبّع الأوردر',
      cod_note: 'مفيش دفع أونلاين — بتدفعي للمندوب وقت الاستلام.',
      ftr_intro1: 'الغزالي — متجر لملابس النساء الكاجوال في المنصورة، تُختار قطعه بعناية وتُقدَّم بأسعار في متناول الجميع.',
      ftr_intro2: 'هذا الموقع من تصميم وتطوير أحمد جابر — Gaber Group Agency، الذي تولّى بناء متجر الغزالي من بدايته: التصميم، والتطوير البرمجي، ونظام إدارة الطلبات.',
      hours: 'يوميًا من ١٠ص لـ ١٠م', rights: 'كل الحقوق محفوظة',
      copyright_short: '© ١٩٩٨–٢٠٢٦ الغزالي', developed_by: 'Developed by Gaber Group Agency',
      governorate: 'المحافظة',
      city_pick_gov: 'اختاري المحافظة الأول عشان نعرض المدن والمراكز اللي جواها',
      city_choose: 'اختاري المدينة / المركز',
      city_mismatch: 'المدينة اللي اختارتها مش تابعة للمحافظة. راجعي المحافظة والمدينة وجرّبي تاني.',
      city_from_list: 'اختاري المدينة من قائمة المحافظة',
      edit_cart: 'تعديل', cod_hint: 'كاش عند الاستلام', more_items: 'قطعة أخرى',
      lang_label: 'اللغة', open_filters: 'الفلاتر', close: 'إغلاق', size_chart: 'جدول المقاسات',
      size_chart_note: 'المقاسات بالسنتيمتر وممكن تختلف من موديل لموديل بسيط.',
      chest: 'الصدر', waist: 'الوسط', hips: 'الأرداف', length: 'الطول',
      breadcrumb_home: 'الرئيسية', loading: 'بيتم التحميل…',
      qty: 'الكمية', order_details: 'تفاصيل الأوردر', placed_at: 'وقت الأوردر',
      wa_intro: 'أوردر جديد من موقع الغازلي'.replace('الغازلي', 'الغزالي'),
      order_note: 'الأوردر اتسجل عندنا. لو حبيتي تأكدي بسرعة، ابعتي نفس الأوردر على واتساب.',
      min_price: 'من', max_price: 'لـ', all: 'الكل'
    },
    en: {
      shop: 'El-Ghazaly', tagline: "Women's casual wear — Mansoura",
      search_ph: 'Search dresses, blouses, abayas…',
      home: 'Home', shop_nav: 'Shop', favorites: 'Favourites', cart: 'Cart',
      new_arrivals: 'New arrivals', you_may_like: 'You may also like', view_all: 'View all',
      hero_eyebrow: 'New collection', hero_title: 'Everyday casual that fits the day',
      hero_text: 'Comfortable pieces in fabrics that move with you, sizes S to XXL, fair prices — from Mansoura to every governorate in Egypt.',
      hero_cta: 'Shop the collection',
      trust_1: 'Chosen fabrics', trust_1s: 'Cotton, linen, denim',
      trust_2: 'Sizes S–XXL', trust_2s: 'One consistent cut',
      trust_3: 'Cash on delivery', trust_3s: 'Across Egypt',
      categories: 'Categories', products: 'products', results_for: 'Results for',
      filters: 'Filters', sort: 'Sort', sort_new: 'Newest', sort_price_asc: 'Price: low to high',
      sort_price_desc: 'Price: high to low', sort_rating: 'Top rated', sort_popular: 'Best selling',
      filter_cat: 'Category', filter_size: 'Size', filter_colour: 'Colour', filter_price: 'Price',
      apply: 'Show results', reset: 'Reset', clear_all: 'Clear all', showing: 'Showing',
      load_more: 'Load more', no_results: 'No matching products', no_results_sub: 'Try removing a filter or searching another word.',
      empty_cart: 'Your cart is empty', empty_cart_sub: "Nothing here yet. Start with what's new.",
      empty_fav: 'No favourites yet', empty_fav_sub: 'Tap the heart on any product and it lands here.',
      start_shopping: 'Start shopping', browse: 'Browse the shop',
      add_to_cart: 'Add to cart', buy_now: 'Buy now', added: 'Added to cart',
      in_cart: 'In cart', out_of_stock: 'Sold out', size: 'Size', colour: 'Colour', product_code: 'Product code',
      size_guide: 'Size guide', description: 'Description', details: 'Details', shipping_returns: 'Shipping & returns',
      shipping_text: 'Delivery is calculated at checkout by governorate, via Bosta (VAT included). Exchange within 14 days if unworn.',
      select_size: 'Choose a size first', select_colour: 'Choose a colour',
      reviews: 'reviews', review: 'review', sold: 'sold',
      related: 'You may also like', back: 'Back',
      cart_title: 'Your cart', order_summary: 'Order summary',
      subtotal: 'Subtotal', discount: 'Discount', order_discount: 'Order discount', delivery_fee: 'Delivery', total: 'Total', free: 'Free',
      checkout: 'Checkout', continue_shopping: 'Continue shopping', remove: 'Remove',
      checkout_title: 'Checkout', contact_details: 'Delivery details',
      name: 'Full name', phone: 'Mobile number', address: 'Full address', city: 'Area',
      notes: 'Notes (optional)',
      area: 'Area / district',
      phone2: 'Second phone (optional)',
      sec_contact: 'Contact details',
      sec_address: 'Delivery address',
      sec_delivery: 'Delivery',
      city: 'City / district',
      street: 'Street',
      building: 'Building no.',
      floor: 'Floor (optional)',
      apartment: 'Apartment (optional)',
      landmark: 'Nearest landmark (optional)',
      delivery_time: 'Preferred delivery time',
      t_any: 'Any time',
      t_morning: 'Morning (9am – 2pm)',
      t_afternoon: 'Afternoon (2pm – 6pm)',
      t_evening: 'Evening (6pm – 10pm)',
 cod: 'Cash on delivery',
      cod_note: 'You pay the courier when the order arrives. We never ask for card details.',
      place_order: 'Place order', placing: 'Saving your order…',
      required: 'This field is required', phone_invalid: 'Enter a valid Egyptian mobile (e.g. 01012345678)',
      name_short: 'Please write your full name', address_short: 'Please write a more detailed address',
      order_ok: 'Order received', order_ok_sub: 'We will call you to confirm delivery.',
      order_id: 'Order number', order_fail: 'Your order was not saved',
      order_fail_sub: 'Something went wrong. Please try again, or contact us on WhatsApp or by phone.',
      retry: 'Try again', send_whatsapp: 'Send the order on WhatsApp',
      wa_note: 'If your order went through, you do not need WhatsApp. This button is only a confirmation.',
      items: 'Items', payment: 'Payment', cash: 'Cash on delivery',
      footer_about: "A women's casual wear shop in Mansoura. We pick every piece ourselves and price it fairly.",
      footer_links: 'Links', footer_contact: 'Contact', address_line: 'Mansoura — El-Galaa Street',
      ftr_shop: 'Shop', ftr_service: 'Customer service', ftr_contact: 'Contact us', ftr_pay: 'Payment methods',
      ftr_shipping: 'Shipping & delivery', ftr_returns: 'Exchanges & returns', ftr_faq: 'Questions & answers',
      ftr_privacy: 'Privacy policy', track_order: 'Track your order',
      cod_note: 'No online payment — you pay the courier on delivery.',
      ftr_intro1: 'El-Ghazaly — a shop for women’s casual wear in Mansoura. Every piece is chosen with care and priced to stay within reach.',
      ftr_intro2: 'This site was designed and built by Ahmed Gaber — Gaber Group Agency, who took the El-Ghazaly store from the ground up: design, development, and the order-management system.',
      hours: 'Daily, 10am to 10pm', rights: 'All rights reserved',
      copyright_short: '© 1998–2026 EL-GHAZALY', developed_by: 'Developed by Gaber Group Agency',
      governorate: 'Governorate',
      city_pick_gov: 'Pick your governorate first and we will show its cities and centres',
      city_choose: 'Choose your city / centre',
      city_mismatch: 'That city does not belong to the governorate you picked. Check both and try again.',
      city_from_list: 'Choose a city from your governorate list',
      edit_cart: 'Edit', cod_hint: 'Cash on delivery', more_items: 'more items',
      lang_label: 'Language', open_filters: 'Filters', close: 'Close', size_chart: 'Size chart',
      size_chart_note: 'Measurements in centimetres; they vary slightly between models.',
      chest: 'Chest', waist: 'Waist', hips: 'Hips', length: 'Length',
      breadcrumb_home: 'Home', loading: 'Loading…',
      qty: 'Quantity', order_details: 'Order details', placed_at: 'Placed',
      wa_intro: 'New order from the El-Ghazaly website',
      order_note: 'Your order is saved with us. To confirm faster you can also send it on WhatsApp.',
      min_price: 'From', max_price: 'To', all: 'All'
    }
  };

  function lang() {
    var l = localStorage.getItem('g_lang');
    return l === 'en' ? 'en' : 'ar';
  }
  function t(key) { return (T[lang()] && T[lang()][key]) || T.ar[key] || key; }
  function setLang(l) {
    localStorage.setItem('g_lang', l === 'en' ? 'en' : 'ar');
    document.documentElement.lang = l;
    document.documentElement.dir = l === 'en' ? 'ltr' : 'rtl';
    applyI18n();
    document.dispatchEvent(new CustomEvent('gz:lang', { detail: l }));
  }
  function applyI18n() {
    var l = lang();
    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      var k = el.getAttribute('data-i18n');
      var v = (T[l] && T[l][k]) || T.ar[k];
      if (v != null) el.textContent = v;
    });
    document.querySelectorAll('[data-i18n-ph]').forEach(function (el) {
      var v = (T[l] && T[l][el.getAttribute('data-i18n-ph')]) || '';
      el.setAttribute('placeholder', v);
    });
    document.querySelectorAll('[data-i18n-aria]').forEach(function (el) {
      var v = (T[l] && T[l][el.getAttribute('data-i18n-aria')]) || '';
      el.setAttribute('aria-label', v);
    });
    document.querySelectorAll('.lang-switch button').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-lang') === l));
    });
    var ti = document.querySelector('title[data-i18n]');
    if (ti) document.title = ti.textContent;
  }

  /* ---------------------------------------------------------------- helpers */
  function money(n) {
    n = Math.round(n);
    if (lang() === 'ar') {
      return new Intl.NumberFormat('ar-EG', { maximumFractionDigits: 0 }).format(n) + ' ' + CONFIG.currency.ar;
    }
    return CONFIG.currency.en + ' ' + new Intl.NumberFormat('en-EG', { maximumFractionDigits: 0 }).format(n);
  }
  function num(n) {
    return lang() === 'ar'
      ? new Intl.NumberFormat('ar-EG').format(n)
      : new Intl.NumberFormat('en-EG').format(n);
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function pname(p) { return p.name[lang()] || p.name.ar; }
  function pcat(p) {
    var c = window.GZ_CATS || {};
    var m = c[p.cat];
    return m ? m[lang()] || m.ar : '';
  }
  var COLOUR_MAP = {black:{hex:'#1F1F22',ar:'أسود',en:'Black'},offwhite:{hex:'#F1ECE4',ar:'أوف وايت',en:'Off-white'},cream:{hex:'#E7DCC7',ar:'كريمي',en:'Cream'},beige:{hex:'#D6C0A1',ar:'بيج',en:'Beige'},tan:{hex:'#B98F63',ar:'جملي',en:'Camel'},brown:{hex:'#6F4A32',ar:'بني',en:'Brown'},grey:{hex:'#8B8B90',ar:'رمادي',en:'Grey'},navy:{hex:'#26304A',ar:'كحلي',en:'Navy'},blue:{hex:'#4A6E9E',ar:'أزرق',en:'Blue'},lightblue:{hex:'#A9C3D6',ar:'أزرق فاتح',en:'Light Blue'},teal:{hex:'#2E6B6B',ar:'تركواز',en:'Teal'},olive:{hex:'#6B7248',ar:'زيتي',en:'Olive'},mint:{hex:'#BFD8C6',ar:'نعناعي',en:'Mint'},red:{hex:'#B33A3A',ar:'أحمر',en:'Red'},burgundy:{hex:'#6E2436',ar:'نبيتي',en:'Burgundy'},pink:{hex:'#E3A8B6',ar:'وردي',en:'Pink'},rose:{hex:'#C4748A',ar:'روز',en:'Rose'},purple:{hex:'#6E4C7F',ar:'موف',en:'Purple'},yellow:{hex:'#E0C060',ar:'أصفر',en:'Yellow'},orange:{hex:'#D08A4A',ar:'برتقالي',en:'Orange'},printed:{hex:'#B08D8D',ar:'طبعة زهور',en:'Floral Print'}};
  function colourOf(key) {
    var list = window.GZ_COLOURS || [];
    for (var i = 0; i < list.length; i++) if (list[i].key === key) return list[i];
    var m = COLOUR_MAP[key];
    if (m) return { key: key, hex: m.hex, ar: m.ar, en: m.en };
    return { key: key, hex: '#ccc', ar: key, en: key };
  }
  function cname(k) { if (!k) return ''; var c = colourOf(k); return c[lang()] || c.ar || ''; }
  function pcode(id) { return id ? 'G' + String(id).toUpperCase().replace(/^G/, '') : ''; }
  function setHeaderVar() {
    var h = document.querySelector('.hdr');
    if (h) document.documentElement.style.setProperty('--header-h', Math.round(h.getBoundingClientRect().height) + 'px');
  }
  function imgUrl(pid, size) {
    if (/^https?:/i.test(pid || '')) return pid;
    return url('assets/img/products/') + pid + '-' + (size || 'card') + '.jpg';
  }

  /* ------------------------------------------------------------------ store */
  var Store = {
    cart: function () { try { return JSON.parse(localStorage.getItem('g_cart') || '[]'); } catch (e) { return []; } },
    setCart: function (v) { localStorage.setItem('g_cart', JSON.stringify(v)); Store.sync(); },
    favs: function () { try { return JSON.parse(localStorage.getItem('g_favs') || '[]'); } catch (e) { return []; } },
    setFavs: function (v) { localStorage.setItem('g_favs', JSON.stringify(v)); Store.sync(); },
    toggleFav: function (id) {
      var f = Store.favs(), i = f.indexOf(id);
      if (i > -1) f.splice(i, 1); else f.push(id);
      Store.setFavs(f);
      return i === -1;
    },
    isFav: function (id) { return Store.favs().indexOf(id) > -1; },
    add: function (item) {
      var c = Store.cart();
      var key = item.id + '|' + (item.size || '') + '|' + (item.colour || '');
      var found = null;
      for (var i = 0; i < c.length; i++) {
        if (c[i].id + '|' + (c[i].size || '') + '|' + (c[i].colour || '') === key) { found = c[i]; break; }
      }
      if (found) found.qty += item.qty || 1;
      else c.push({ id: item.id, slug: item.slug, href: item.href || '', name: item.name, price: item.price, old: item.old || 0, img: item.img, size: item.size, colour: item.colour, qty: item.qty || 1 });
      Store.setCart(c);
    },
    setQty: function (i, q) {
      var c = Store.cart();
      if (!c[i]) return;
      c[i].qty = Math.max(1, Math.min(20, q));
      Store.setCart(c);
    },
    remove: function (i) { var c = Store.cart(); c.splice(i, 1); Store.setCart(c); },
    count: function () { return Store.cart().reduce(function (s, i) { return s + i.qty; }, 0); },
    subtotal: function () { return Store.cart().reduce(function (s, i) { return s + i.price * i.qty; }, 0); },
    gov: function () { return localStorage.getItem('g_gov') || ''; },
    setGov: function (k) { localStorage.setItem('g_gov', k); Store.sync(); },
    delivery: function () {
      var s = Store.subtotal();
      if (!s) return 0;
      var g = Store.gov();
      return g ? shippingFee(g) : 0;
    },
    sync: function () {
      var n = Store.count();
      document.querySelectorAll('[data-cart-count]').forEach(function (el) {
        el.textContent = num(n); el.hidden = n === 0;
      });
      var f = Store.favs().length;
      document.querySelectorAll('[data-fav-count]').forEach(function (el) {
        el.textContent = num(f); el.hidden = f === 0;
      });
      if (window.GZ && window.GZ.popBadges) window.GZ.popBadges();
      document.dispatchEvent(new CustomEvent('gz:store'));
    }
  };
  window.GZ = { t: t, lang: lang, setLang: setLang, money: money, num: num, esc: esc, Store: Store,
    pname: pname, pcat: pcat, cname: cname, colourOf: colourOf, imgUrl: imgUrl, CONFIG: CONFIG };


  function govInfo(key) {
    var g = CONFIG.governorates.filter(function (x) { return x.key === key; })[0];
    return g || CONFIG.governorates.filter(function (x) { return x.key === CONFIG.shipping.defaultGov; })[0];
  }
  function gname(key) { var g = govInfo(key); return g[lang()] || g.ar; }
  function zoneName(key) {
    var g = govInfo(key);
    var z = CONFIG.shipping.zones.filter(function (x) { return x.key === g.zone; })[0];
    return z ? (z[lang()] || z.ar) : '';
  }
  function shippingFee(govKey, rowKey) {
    var row = CONFIG.shipping.rows.filter(function (r) { return r.key === (rowKey || CONFIG.shipping.defaultRow); })[0];
    if (!row) return 0;
    return row.rates[govInfo(govKey).zone] || 0;
  }
  window.GZ.shippingFee = shippingFee;
  window.GZ.gname = gname;

  /* ------------------------------------------------------------------ toast */
  var toastTimer;
  function toast(msg) {
    var el = document.querySelector('.toast');
    if (!el) { el = document.createElement('div'); el.className = 'toast'; el.innerHTML = '<span></span>'; document.body.appendChild(el); }
    el.querySelector('span').textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 1900);
  }
  window.GZ.toast = toast;

  /* ------------------------------------------------------------ card render */
  function discountFor(sub) {
    var d = CONFIG.discount;
    if (!d || !d.amount || !d.threshold) return 0;
    return sub >= d.threshold ? d.amount : 0;
  }
  function stars(r) { return '★'; }
  function cardHTML(p, i) {
    var eager = (i || 0) < 8;
    var lazyAttr = eager ? '' : ' loading="lazy"';
    var fav = Store.isFav(p.id);
    var badge = '';
    if (p.old) badge = '<span class="tag sale">' + (lang() === 'ar' ? 'خصم' : 'Sale') + '</span>';
    else if (p.added < 25) badge = '<span class="tag">' + (lang() === 'ar' ? 'جديد' : 'New') + '</span>';
    var sw = p.colors.slice(0, 3).map(function (c) {
      var cc = colourOf(c);
      return '<i class="sw" style="background:' + cc.hex + '" title="' + esc(cname(c)) + '"></i>';
    }).join('');
    if (p.colors.length > 3) sw += '<i class="sw-more">+' + num(p.colors.length - 3) + '</i>';
    return '<article class="card reveal">' +
      '<a class="card-media" href="' + (p.href || (url('p/') + p.slug + '/')) + '" aria-label="' + esc(pname(p)) + '">' +
      '<img src="' + imgUrl(p.img[0], 'card') + '" width="400" height="533" alt="' + esc(pname(p)) + '"' + lazyAttr +
      ' decoding="async" onload="this.parentNode.classList.add(\'is-ready\')" onerror="this.parentNode.classList.add(\'is-ready\')">' +
      '</a>' + badge +
      '<button class="fav" data-fav="' + p.id + '" aria-pressed="' + fav + '" aria-label="' + (lang() === 'ar' ? 'أضيفي للمفضلة' : 'Add to favourites') + '">' +
      '<svg viewBox="0 0 24 24"><path d="M12 20s-7-4.35-7-9a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 4.65-7 9-7 9z"/></svg></button>' +
      '<div class="card-body">' +
      '<span class="card-cat">' + esc(pcat(p)) + '</span>' +
      '<h3 class="card-name"><a href="' + (p.href || (url('p/') + p.slug + '/')) + '">' + esc(pname(p)) + '</a></h3>' +
      '<div class="price-row"><span class="price">' + money(p.price) + '</span>' +
      (p.old ? '<span class="old">' + money(p.old) + '</span>' : '') +
      '<span class="swatches">' + sw + '</span></div>' +
      '<div class="card-pick" hidden></div>' +
'<div class="card-acts">' +
      '<button type="button" class="c-act c-buy" data-cact="buy" data-pid="' + p.id + '">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 6h15l-1.6 9H7.2z"/><circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/></svg>' +
      '<span>' + (lang() === 'ar' ? 'اشتري الآن' : 'Buy now') + '</span></button>' +
      '<button type="button" class="c-act c-cart" data-cact="cart" data-pid="' + p.id + '">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>' +
      '<span>' + (lang() === 'ar' ? 'أضيفي للسلة' : 'Add to cart') + '</span></button>' +
      '</div>' +
            '</div></article>';
  }
  /* ------------------------------------------------- entrance / exit transition */
  (function () {
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var cta = document.getElementById('heroCta');
    if (cta && !reduce) {
      cta.addEventListener('click', function (e) {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
        e.preventDefault();
        var href = cta.getAttribute('href');
        try { sessionStorage.setItem('gz-enter', '1'); } catch (err) {}
        document.body.classList.add('gz-leaving');
        setTimeout(function () { window.location.href = href; }, 470);
      });
    }
    var root = document.documentElement;
    if (root.classList.contains('gz-enter')) {
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          root.classList.add('gz-enter-run');
          setTimeout(function () {
            root.classList.remove('gz-enter');
            root.classList.remove('gz-enter-run');
          }, 1100);
        });
      });
    }
  })();

  /* --------------------------------------------------- button feedback */
  /* the badge answers when the item lands, not when the button is pressed */
  function holdBadge(prev) {
    document.querySelectorAll('[data-cart-count]').forEach(function (el) {
      el.textContent = num(prev); el.hidden = prev === 0;
    });
  }
  function pulseCart() {
    var els = document.querySelectorAll('[data-cart-count],.cart-count,.badge');
    for (var i = 0; i < els.length; i++) {
      (function (el) {
        el.classList.remove('pop');
        void el.offsetWidth;
        el.classList.add('pop');
        setTimeout(function () { el.classList.remove('pop'); }, 520);
      })(els[i]);
    }
  }

  function flashAdded(btn) {
    if (!btn) return;
    var old = btn.innerHTML;
    btn.classList.add('is-added');
    btn.innerHTML = '<span>' + (lang() === 'ar' ? 'تمت الإضافة' : 'Added') + '</span>';
    setTimeout(function () {
      btn.classList.remove('is-added');
      btn.innerHTML = old;
    }, 1500);
  }

  (function initRipple() {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    document.addEventListener('pointerdown', function (e) {
      var t = e.target && e.target.closest ? e.target.closest('.btn,.pill-btn,.fopt,.fav,.qty button') : null;
      if (!t || t.disabled) return;
      var r = t.getBoundingClientRect();
      var d = Math.max(r.width, r.height);
      var s = document.createElement('span');
      s.className = 'ripple';
      s.style.width = s.style.height = d + 'px';
      s.style.left = (e.clientX - r.left - d / 2) + 'px';
      s.style.top = (e.clientY - r.top - d / 2) + 'px';
      t.appendChild(s);
      setTimeout(function () { if (s.parentNode) s.parentNode.removeChild(s); }, 620);
    }, { passive: true });
  })();

  window.GZ.cardHTML = cardHTML;

  function bindFavs(root) {
    (root || document).querySelectorAll('[data-fav]').forEach(function (b) {
      if (b.dataset.bound) return;
      b.dataset.bound = '1';
      b.addEventListener('click', function (e) {
        e.preventDefault(); e.stopPropagation();
        var on = Store.toggleFav(b.getAttribute('data-fav'));
        b.setAttribute('aria-pressed', String(on));
        toast(on ? (lang() === 'ar' ? 'اتضاف للمفضلة' : 'Added to favourites')
                 : (lang() === 'ar' ? 'اتشال من المفضلة' : 'Removed from favourites'));
      });
    });
  }
  window.GZ.bindFavs = bindFavs;


  /* ---------------------------------------------------------------- motion */
  var io = ('IntersectionObserver' in window) ? new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
    });
  }, { rootMargin: '80px 0px -40px' }) : null;

  function reveal(root) {
    var els = (root || document).querySelectorAll('.reveal:not(.in)');
    els.forEach(function (el, i) {
      if (!el.style.getPropertyValue('--d')) el.style.setProperty('--d', Math.min(i * 45, 360) + 'ms');
      if (io) io.observe(el); else el.classList.add('in');
    });
    // fail-safe: nothing may stay invisible if the observer never fires
    clearTimeout(window.__revealT);
    window.__revealT = setTimeout(function () {
      document.querySelectorAll('.reveal:not(.in)').forEach(function (el) { el.classList.add('in'); });
    }, 900);
  }
  window.GZ.reveal = reveal;
  window.GZ.popBadges = popBadges;

  function popBadges() {
    document.querySelectorAll('.badge').forEach(function (b) {
      if (b.hidden) return;
      b.classList.remove('pop');
      void b.offsetWidth;
      b.classList.add('pop');
    });
  }

  /* ------------------------------------------------------------------ boot */
  document.addEventListener('DOMContentLoaded', function () {
    var l = lang();
    setHeaderVar();
    window.addEventListener('resize', setHeaderVar);
    window.addEventListener('load', setHeaderVar);
    document.documentElement.lang = l;
    document.documentElement.dir = l === 'en' ? 'ltr' : 'rtl';
    applyI18n();
    document.querySelectorAll('.lang-switch button').forEach(function (b) {
      b.addEventListener('click', function () {
        var l2 = b.getAttribute('data-lang');
        if (l2 === lang()) return;
        document.documentElement.classList.add('lang-fading');
        setTimeout(function () { setLang(l2); document.documentElement.classList.remove('lang-fading'); reveal(document); }, 130);
      });
    });
    Store.sync();
    bindFavs(document);
    reveal(document);
    document.querySelectorAll('form[data-search]').forEach(function (f) {
      f.addEventListener('submit', function (e) {
        e.preventDefault();
        var q = f.querySelector('input').value.trim();
        location.href = url('shop') + (q ? '?q=' + encodeURIComponent(q) : '');
      });
    });
    var page = document.body.getAttribute('data-page');
    if (page === 'home') initHome();
    if (page === 'shop') initShop();
    if (page === 'product') {
      var dEl = document.getElementById('pdpData');
      var raw = dEl ? (dEl.textContent || '').trim() : '';
      if (raw === '' || raw === '{}') feedProduct(qs('code') || '');
      else initProduct();
    }
    initCardActs();
    initNavActive();
    if (page === 'cart') initCart();
    if (page === 'checkout') initCheckout();
    initReviews();
    initWelcome();
    if (page === 'favs') initFavs();
    if (page === 'order') initOrder();
    if (page === 'invoice') initInvoice();
    if (page === 'track') initTrack();
  });
  document.addEventListener('gz:lang', function () {
    var page = document.body.getAttribute('data-page');
    if (page === 'shop' && window.GZ_shopRerender) window.GZ_shopRerender();
    if (page === 'cart') initCart();
    if (page === 'favs') initFavs();
    if (page === 'home' && window.GZ_homeRerender) window.GZ_homeRerender();
    if (page === 'product' && window.GZ_pdpRerender) window.GZ_pdpRerender();
    if (page === 'order' && window.GZ_orderRerender) window.GZ_orderRerender();
    bindFavs(document);
  });

  /* ------------------------------------------------------------------- home */
  function applyData(d) {
    window.GZ_DATA = d;
    window.GZ_CATS = {};
    d.cats.forEach(function (c) { window.GZ_CATS[c.key] = c; });
    window.GZ_COLOURS = d.colours;
  }
  function fetchT(u, init, ms) {
    if (typeof init === 'number') { ms = init; init = null; }
    var opts = init || {};
    opts.credentials = 'omit';
    if (typeof AbortController === 'undefined') return fetch(u, opts);
    var ac = new AbortController();
    var to = setTimeout(function () { ac.abort(); }, ms || 3000);
    opts.signal = ac.signal;
    return fetch(u, opts).then(function (r) { clearTimeout(to); return r; },
      function (e) { clearTimeout(to); throw e; });
  }
  function colourKeyOk(k) {
    return (window.GZ_COLOURS || []).some(function (c) { return c.key === k; });
  }
  /* dashboard-added product: same shape as the catalogue, images are absolute URLs */
  function normFeed(x) {
    if (!x || typeof x !== 'object') return null;
    var digits = String(x.code || x.id || '').toUpperCase().replace(/[^0-9]/g, '');
    if (!digits) return null;
    var nm = x.name || {}, ds = x.desc || {};
    if (!nm.ar) return null;
    var price = Math.round(+x.price || 0);
    if (!price) return null;
    var cat = String(x.cat || '');
    if (!window.GZ_CATS || !window.GZ_CATS[cat]) return null;
    var sizes = (Array.isArray(x.sizes) ? x.sizes : []).filter(function (v) {
      return ['S', 'M', 'L', 'XL', 'XXL'].indexOf(v) > -1;
    });
    if (!sizes.length) return null;
    var stock = {};
    if (x.stock && typeof x.stock === 'object') {
      Object.keys(x.stock).forEach(function (k) { stock[k] = !!x.stock[k]; });
    }
    var gal = {}, colors = [];
    if (x.gal && typeof x.gal === 'object') {
      Object.keys(x.gal).forEach(function (k) {
        if (x.gal[k] && colourKeyOk(k)) { gal[k] = String(x.gal[k]); colors.push(k); }
      });
    }
    if (!colors.length) {
      var imgs = Array.isArray(x.images) ? x.images : (Array.isArray(x.img) ? x.img : []);
      var first = imgs.filter(function (u) { return typeof u === 'string' && /^https?:/i.test(u); })[0];
      if (!first) return null;
      // keep the colours the dashboard published; only an unknown/absent list falls back,
      // and an unknown key shows no colour name at all rather than a wrong one
      var given = Array.isArray(x.colors) ? x.colors.filter(function (k) { return typeof k === 'string' && k; }) : [];
      var known = given.filter(colourKeyOk);
      if (known.length) {
        var extra = imgs.filter(function (u) { return typeof u === 'string' && /^https?:/i.test(u); });
        known.forEach(function (k, i) { gal[k] = extra[i] || extra[0] || first; colors.push(k); });
      } else {
        // unknown keys, or none published: no colour chip and no invented colour name
        colors = [];
        gal.__none = first;
      }
    }
    var tsRaw = x.added || x.created_at || x.createdAt || '';
    var ts = typeof tsRaw === 'number' ? tsRaw : (Date.parse(tsRaw) || 0);
    return {
      id: 'g' + digits, slug: x.slug || ('g' + digits), cat: cat,
      name: { ar: String(nm.ar || ''), en: String(nm.en || nm.ar || '') },
      desc: { ar: String(ds.ar || ''), en: String(ds.en || ds.ar || '') },
      price: price, old: Math.round(+x.old || 0),
      sizes: sizes, stock: stock, colors: colors, gal: gal,
      img: [gal[colors[0]] || gal.__none || first || ''],
      href: url('p/') + '?code=G' + digits,
      rating: +x.rating || 5, reviews: +x.reviews || 0, sold: +x.sold || 0,
      added: ts ? -(ts / 1e10) : -1e6, feed: true
    };
  }
  /* the feed is additive and never required: any failure leaves the static catalogue alone */
  function loadFeed(d) {
    if (!CONFIG.feedUrl || window.GZ_feedState) return;
    window.GZ_feedState = 'loading';
    fetchT(CONFIG.feedUrl, 3000).then(function (r) {
      if (!r.ok) throw new Error('feed ' + r.status);
      return r.json();
    }).then(function (j) {
      var items = (j && (j.products || j.items)) || [];
      var have = {}, n = 0;
      d.products.forEach(function (p) { have[p.id] = 1; });
      items.forEach(function (x) {
        var f = normFeed(x);
        if (f && !have[f.id]) { have[f.id] = 1; d.products.unshift(f); n++; }
      });
      window.GZ_feedState = n ? 'ok' : 'empty';
      window.GZ_feedCount = n;
      if (!n) return;
      if (window.GZ_homeRerender) window.GZ_homeRerender();
      if (window.GZ_shopRerender) window.GZ_shopRerender();
      if (window.GZ_feedReady) window.GZ_feedReady();
    }).catch(function () { window.GZ_feedState = 'error'; });
  }
  function loadData(cb) {
    if (window.GZ_DATA) return cb(window.GZ_DATA);
    if (window.GZ_dataPending) { window.GZ_dataQueue.push(cb); return; }
    window.GZ_dataPending = true;
    window.GZ_dataQueue = [cb];
    fetch(url('data/products.json')).then(function (r) { return r.json(); }).then(function (d) {
      applyData(d);
      var q = window.GZ_dataQueue; window.GZ_dataQueue = [];
      q.forEach(function (f) { f(d); });
      loadFeed(d);
    }).catch(function () { window.GZ_dataPending = false; });
  }
  window.GZ_loadData = loadData;

  function initHome() {
    loadData(function (d) {
      window.GZ_homeRerender = function () {
        var newer = d.products.slice(0, 10);
        document.getElementById('newRow').innerHTML = newer.map(cardHTML).join('');
        var picks = d.products.slice(10, 20);
        document.getElementById('likeRow').innerHTML = picks.map(cardHTML).join('');
        bindFavs(document);
        reveal(document);
      };
      window.GZ_homeRerender();
    });
  }

  /* ------------------------------------------------------------------- shop */
  function qs(name) { return new URLSearchParams(location.search).get(name); }

  function initShop() {
    loadData(function (d) {
      var state = {
        cats: (qs('cat') || '').split(',').filter(Boolean),
        sizes: (qs('size') || '').split(',').filter(Boolean),
        colours: (qs('colour') || '').split(',').filter(Boolean),
        max: parseInt(qs('max') || '0', 10) || 0,
        q: qs('q') || '',
        sort: qs('sort') || 'new',
        shown: 0
      };
      var pageSize = 24;
      var grid = document.getElementById('grid');
      var sentinel = document.getElementById('sentinel');
      var countEl = document.getElementById('resultCount');
      var activeEl = document.getElementById('activeFilters');
      var list = [];

      function match(p) {
        if (state.cats.length && state.cats.indexOf(p.cat) === -1) return false;
        if (state.sizes.length) {
          var okS = state.sizes.some(function (s) { return p.sizes.indexOf(s) > -1; });
          if (!okS) return false;
        }
        if (state.colours.length) {
          var okC = state.colours.some(function (c) { return p.colors.indexOf(c) > -1; });
          if (!okC) return false;
        }
        if (state.max && p.price > state.max) return false;
        if (state.q) {
          var q = state.q.toLowerCase().trim();
          var hay = (p.name.ar + ' ' + p.name.en + ' ' + p.cat + ' ' +
            (window.GZ_CATS[p.cat] ? window.GZ_CATS[p.cat].ar + ' ' + window.GZ_CATS[p.cat].en : '')).toLowerCase();
          var words = q.split(/\s+/).filter(Boolean);
          var hit = words.every(function (w) { return hay.indexOf(w) > -1; });
          if (!hit) return false;
        }
        return true;
      }
      function sortList() {
        if (state.sort === 'price_asc') list.sort(function (a, b) { return a.price - b.price; });
        else if (state.sort === 'price_desc') list.sort(function (a, b) { return b.price - a.price; });
        else if (state.sort === 'rating') list.sort(function (a, b) { return b.rating - a.rating; });
        else if (state.sort === 'popular') list.sort(function (a, b) { return b.sold - a.sold; });
        else list.sort(function (a, b) { return a.added - b.added; });
      }
      function render(reset) {
        list = d.products.filter(match);
        sortList();
        if (reset) { state.shown = 0; grid.innerHTML = ''; }
        var slice = list.slice(state.shown, state.shown + pageSize);
        grid.insertAdjacentHTML('beforeend', slice.map(cardHTML).join(''));
        state.shown += slice.length;
        countEl.textContent = t('showing') + ' ' + num(state.shown) + ' / ' + num(list.length) + ' ' + t('products');
        (function () {
          var subEl = document.getElementById('shopSub');
          if (!subEl) return;
          var a = subEl.querySelector('.lang-ar'), e = subEl.querySelector('.lang-en');
          var filtered = !!(state.q || state.cats.length || state.sizes.length || state.colours.length || state.max);
          if (a) a.textContent = filtered ? num(list.length) + ' منتج مطابق' : num(list.length) + ' منتج — كل حاجة في المتجر تحت إيدك';
          if (e) e.textContent = filtered ? list.length + ' matching products' : list.length + ' products — the whole shop in one place';
        })();
        document.getElementById('emptyState').hidden = list.length !== 0;
        sentinel.hidden = state.shown >= list.length;
        bindFavs(grid);
        reveal(grid);
        renderActive();
        syncURL();
      }
      function renderActive() {
        var out = [];
        state.cats.forEach(function (c) { out.push(chip(GZ_CATS[c][lang()], 'cat', c)); });
        state.sizes.forEach(function (s) { out.push(chip(s, 'size', s)); });
        state.colours.forEach(function (c) { out.push(chip(cname(c), 'colour', c)); });
        if (state.max) out.push(chip('≤ ' + money(state.max), 'max', ''));
        if (state.q) out.push(chip('“' + state.q + '”', 'q', ''));
        activeEl.innerHTML = out.join('');
        activeEl.querySelectorAll('button').forEach(function (b) {
          b.addEventListener('click', function () {
            var k = b.getAttribute('data-k'), v = b.getAttribute('data-v');
            if (k === 'q') state.q = '';
            else if (k === 'max') state.max = 0;
            else state[k + 's' in state ? k + 's' : k] = state[k + 's'] ? state[k + 's'].filter(function (x) { return x !== v; }) : [];
            render(true);
          });
        });
        document.querySelectorAll('.fopt').forEach(function (b) {
          var k = b.getAttribute('data-k'), v = b.getAttribute('data-v');
          var arr = k === 'cat' ? state.cats : k === 'size' ? state.sizes : state.colours;
          b.setAttribute('aria-pressed', String(arr.indexOf(v) > -1));
        });
      }
      function chip(label, k, v) {
        return '<span class="fchip">' + esc(label) + '<button data-k="' + k + '" data-v="' + esc(v) + '" aria-label="' + t('clear_all') + '">×</button></span>';
      }
      function syncURL() {
        var u = new URLSearchParams();
        if (state.cats.length) u.set('cat', state.cats.join(','));
        if (state.sizes.length) u.set('size', state.sizes.join(','));
        if (state.colours.length) u.set('colour', state.colours.join(','));
        if (state.max) u.set('max', state.max);
        if (state.q) u.set('q', state.q);
        if (state.sort !== 'new') u.set('sort', state.sort);
        history.replaceState(null, '', location.pathname + (u.toString() ? '?' + u.toString() : ''));
      }

      // build filter UI
      var fc = document.getElementById('fCats'), fs = document.getElementById('fSizes'), fco = document.getElementById('fColours');
      fc.innerHTML = d.cats.map(function (c) {
        return '<button class="fopt" data-k="cat" data-v="' + c.key + '">' + esc(c[lang()] || c.ar) + '</button>';
      }).join('');
      var allSizes = ['S', 'M', 'L', 'XL', 'XXL', '36', '37', '38', '39', '40', '41', '42'];
      fs.innerHTML = allSizes.map(function (s) { return '<button class="fopt" data-k="size" data-v="' + s + '">' + s + '</button>'; }).join('');
      fco.innerHTML = d.colours.map(function (c) {
        return '<button class="fopt col" data-k="colour" data-v="' + c.key + '"><i class="sw" style="background:' + c.hex + '"></i>' + esc(c[lang()] || c.ar) + '</button>';
      }).join('');
      document.querySelectorAll('.fopt').forEach(function (b) {
        b.addEventListener('click', function () {
          var k = b.getAttribute('data-k'), v = b.getAttribute('data-v');
          var arr = k === 'cat' ? state.cats : k === 'size' ? state.sizes : state.colours;
          var i = arr.indexOf(v);
          if (i > -1) arr.splice(i, 1); else arr.push(v);
          render(true);
        });
      });
      var range = document.getElementById('priceRange');
      var rangeVal = document.getElementById('priceVal');
      if (range) {
        range.value = state.max || range.max;
        rangeVal.textContent = state.max ? '≤ ' + money(state.max) : t('all');
        range.addEventListener('input', function () {
          rangeVal.textContent = '≤ ' + money(+range.value);
        });
        range.addEventListener('change', function () { state.max = +range.value; render(true); });
      }
      document.getElementById('sortSel').value = state.sort;
      document.getElementById('sortSel').addEventListener('change', function (e) { state.sort = e.target.value; render(true); });

      // drawer
      var drawer = document.getElementById('drawer');
      document.getElementById('openFilters').addEventListener('click', function () { drawer.classList.add('open'); });
      drawer.querySelector('.drawer-bg').addEventListener('click', function () { drawer.classList.remove('open'); });
      drawer.querySelectorAll('[data-close]').forEach(function (b) { b.addEventListener('click', function () { drawer.classList.remove('open'); }); });
      document.getElementById('resetFilters').addEventListener('click', function () {
        state.cats = []; state.sizes = []; state.colours = []; state.max = 0;
        if (range) { range.value = range.max; rangeVal.textContent = t('all'); }
        render(true);
      });
      document.getElementById('applyFilters').addEventListener('click', function () { drawer.classList.remove('open'); });

      // infinite scroll
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) { if (e.isIntersecting && state.shown < list.length) render(false); });
      }, { rootMargin: '600px' });
      io.observe(sentinel);

      // title + chips
      if (state.cats.length === 1) {
        var c = GZ_CATS[state.cats[0]];
        document.getElementById('pageTitle').textContent = c[lang()] || c.ar;
      } else if (state.q) {
        document.getElementById('pageTitle').textContent = t('results_for') + ' “' + state.q + '”';
      }
      window.GZ_shopRerender = function () {
        fc.innerHTML = d.cats.map(function (c) {
          return '<button class="fopt" data-k="cat" data-v="' + c.key + '">' + esc(c[lang()] || c.ar) + '</button>';
        }).join('');
        fco.innerHTML = d.colours.map(function (c) {
          return '<button class="fopt col" data-k="colour" data-v="' + c.key + '"><i class="sw" style="background:' + c.hex + '"></i>' + esc(c[lang()] || c.ar) + '</button>';
        }).join('');
        document.querySelectorAll('.fopt').forEach(function (b) {
          b.addEventListener('click', function () {
            var k = b.getAttribute('data-k'), v = b.getAttribute('data-v');
            var arr = k === 'cat' ? state.cats : k === 'size' ? state.sizes : state.colours;
            var i = arr.indexOf(v);
            if (i > -1) arr.splice(i, 1); else arr.push(v);
            render(true);
          });
        });
        if (state.cats.length === 1) {
          var c2 = GZ_CATS[state.cats[0]];
          document.getElementById('pageTitle').textContent = c2[lang()] || c2.ar;
        }
        render(true);
      };
      render(true);
    });
  }

  /* ---------------------------------------------------------------- product */
  /* --------------------------------------------------- dashboard product page */
  /* /p/?code=G2001 renders the same template from the feed instead of static markup */
  function showFeedMissing() {
    var m = document.getElementById('feedMissing');
    var w = document.querySelector('.pdp');
    if (m) m.hidden = false;
    if (w) w.hidden = true;
    var cr = document.getElementById('feedCrumbs');
    if (cr) cr.innerHTML = '';
  }
  function fillFeedPdp(code) {
    var digits = String(code || '').toUpperCase().replace(/[^0-9]/g, '');
    var d = window.GZ_DATA;
    if (!d || !digits) return showFeedMissing();
    if (window.__pdpFilled === digits) return;
    var p = null;
    for (var i = 0; i < d.products.length; i++) {
      if (d.products[i].id === 'g' + digits) { p = d.products[i]; break; }
    }
    if (!p) {
      if (window.GZ_feedState === 'loading') return;   // wait for the dashboard feed before calling it missing
      return showFeedMissing();
    }
    var wrapEl = document.querySelector('.pdp');
    if (wrapEl) wrapEl.hidden = false;
    var missEl = document.getElementById('feedMissing');
    if (missEl) missEl.hidden = true;
    var sizesEl = document.querySelector('.pdp .sizes');
    if (sizesEl) {
      sizesEl.innerHTML = p.sizes.map(function (v) {
        var out = p.stock && p.stock[v] === false;
        return '<button class="size' + (out ? ' is-out' : '') + '" data-size="' + v + '" aria-pressed="false" type="button"' +
          (out ? ' disabled aria-disabled="true" aria-label="' + v + ' — غير متوفر"' : '') + '>' + v +
          (out ? '<i class="sz-x" aria-hidden="true"></i><span class="sz-out">غير متوفر</span>' : '') + '</button>';
      }).join('');
    }
    var colEl = document.querySelector('.pdp .colours');
    if (colEl) {
      // a product published without a known colour keeps its photo and loses the colour row
      if (!p.colors.length) {
        var colBlk = colEl.closest ? colEl.closest('.opt-block') : null;
        if (colBlk) colBlk.hidden = true;
      }
      colEl.innerHTML = p.colors.map(function (k, idx) {
        var cc = colourOf(k);
        return '<button class="col-opt" data-colour="' + k + '" aria-pressed="' + (idx === 0) + '" type="button">' +
          '<i class="sw" style="background:' + cc.hex + '"></i>' +
          '<span class="lang-ar">' + esc(cc.ar) + '</span>' +
          '<span class="lang-en">' + esc(cc.en) + '</span></button>';
      }).join('');
    }
    var stem = p.gal[p.colors[0]] || p.img[0];
    var gm = document.getElementById('galMain');
    if (gm) { gm.src = stem; gm.alt = pname(p) + (cname(p.colors[0]) ? ' — ' + cname(p.colors[0]) : ''); }
    var th = document.querySelector('.gal-thumbs');
    if (th) {
      th.innerHTML = '<button class="gal-thumb" data-i="0" data-colour="' + (p.colors[0] || '') + '" aria-pressed="true" type="button">' +
        '<img src="' + stem + '" data-full="' + stem + '" width="74" height="98" alt="' +
        esc(pname(p)) + '" loading="lazy"></button>';
    }
    var codeEl = document.getElementById('pdpCode');
    if (codeEl) codeEl.textContent = pcode(p.id);
    var descEl = document.getElementById('pdpDesc');
    if (descEl) descEl.textContent = p.desc[lang()] || p.desc.ar;
    var catEl = document.getElementById('pdpCat');
    if (catEl) catEl.textContent = pcat(p);
    document.title = pname(p) + ' — الغزالي';
    var cr = document.getElementById('feedCrumbs');
    if (cr) {
      cr.innerHTML = '<a href="/index.html">الرئيسية</a><span>/</span>' +
        '<a href="/shop?cat=' + p.cat + '">' + esc(pcat(p)) + '</a><span>/</span>' +
        '<span class="muted">' + esc(pname(p)) + '</span>';
    }
    var dataEl = document.getElementById('pdpData');
    if (dataEl) {
      dataEl.textContent = JSON.stringify({
        id: p.id, slug: p.slug, href: p.href, price: p.price, old: p.old || 0, colors: p.colors, sizes: p.sizes,
        img: p.img, name: p.name, desc: p.desc, rating: p.rating, reviews: p.reviews,
        sold: p.sold, cat: p.cat, gal: p.gal, stock: p.stock
      });
    }
    window.__pdpFilled = digits;
    initProduct();
    applyI18n();
  }
  function feedProduct(code) {
    window.GZ_feedReady = function () { fillFeedPdp(code); };
    loadData(function () { fillFeedPdp(code); });
  }

  function initProduct() {
    var el = document.getElementById('pdpData');
    if (!el) return;
    var p = JSON.parse(el.textContent);
    var stock0 = p.stock || {};
    var firstOk = p.sizes.filter(function (s) { return stock0[s] !== false; })[0] || p.sizes[0] || null;
    var chosenSize = (p.sizes.indexOf('M') > -1 && stock0.M !== false) ? 'M' : firstOk,
        chosenColour = p.colors[0] || null, mainIdx = 0;
    var galMain = document.getElementById('galMain');
    var galAlt = document.getElementById('galAlt');
    var thumbWrap = document.querySelector('.gal-thumbs');
    var gal = (p.gal && Object.keys(p.gal).length) ? p.gal : (function () { var o = {}; o[p.colors[0]] = p.img[0]; return o; })();
    function stemForColour(c) { return gal[c] || p.img[0]; }
    function fullOf(stem, i) { return /^https?:/i.test(stem) ? stem : url('assets/img/products/') + stem + (i ? '-b' : '-full') + '.jpg'; }
    function cardOf(stem, i) { return /^https?:/i.test(stem) ? stem : url('assets/img/products/') + stem + (i ? '-bcard' : '-card') + '.jpg'; }
    function altOf(c, i) { return pname(p) + ' — ' + cname(c); }
    var swapTimer = null;
    function swapTo(src, alt) {
      if (!galMain || !src) return;
      if (galMain.getAttribute('src') === src) { galMain.alt = alt; return; }
      if (!galAlt || !galAlt.animate) { galMain.src = src; galMain.alt = alt; return; }
      clearTimeout(swapTimer);
      galAlt.src = src; galAlt.alt = alt; galAlt.hidden = false;
      galAlt.style.opacity = '0';
      void galAlt.offsetWidth;
      galAlt.style.opacity = '1';
      galMain.style.opacity = '0';
      swapTimer = setTimeout(function () {
        galMain.src = src; galMain.alt = alt; galMain.style.opacity = '1';
        galAlt.style.opacity = '0';
        setTimeout(function () { galAlt.hidden = true; }, 240);
      }, 220);
    }
    function paintThumbs(col, activeIdx) {
      if (!thumbWrap) return;
      var stem = stemForColour(col);
      thumbWrap.innerHTML = [0, 1].map(function (i) {
        return '<button class="gal-thumb" data-i="' + i + '" data-colour="' + col + '" aria-pressed="' +
          (i === (activeIdx || 0)) + '" type="button"><img src="' + cardOf(stem, i) + '" data-full="' +
          fullOf(stem, i) + '" width="74" height="98" alt="' + esc(altOf(col, i)) + '" loading="lazy"></button>';
      }).join('');
      bindThumbs();
    }
    function bindThumbs() {
      if (!thumbWrap) return;
      thumbWrap.querySelectorAll('.gal-thumb').forEach(function (th) {
        th.addEventListener('click', function () {
          var col = th.getAttribute('data-colour'), i = +th.getAttribute('data-i');
          thumbWrap.querySelectorAll('.gal-thumb').forEach(function (x) { x.setAttribute('aria-pressed', String(x === th)); });
          if (col && col !== chosenColour) { chosenColour = col; paint(); }
          swapTo(th.querySelector('img').getAttribute('data-full'), altOf(col, i));
        });
      });
    }
    bindThumbs();

    function paint() {
      document.getElementById('pdpName').textContent = pname(p);
      document.getElementById('pdpCat').textContent = pcat(p);
      document.getElementById('pdpPrice').innerHTML = money(p.price) +
        (p.old ? ' <span class="old">' + money(p.old) + '</span>' : '') +
        (p.old ? ' <span class="save-badge">-' + Math.round((1 - p.price / p.old) * 100) + '%</span>' : '');
      document.getElementById('pdpDesc').textContent = p.desc[lang()] || p.desc.ar;
      var ratingEl = document.getElementById('pdpRating');
      if (ratingEl) ratingEl.innerHTML = '<span class="star">★</span><b>' +
        (lang() === 'ar' ? num(p.rating).replace('٫', '.') : p.rating.toFixed(1)) + '</b> <span class="count">(' + num(p.reviews) + ' ' + t('reviews') + ')</span>';
      document.getElementById('pdpSizeVal').textContent = chosenSize || t('size');
      document.getElementById('pdpColourVal').textContent = chosenColour ? cname(chosenColour) : '';
      document.querySelectorAll('.size').forEach(function (b) {
        b.setAttribute('aria-pressed', String(b.getAttribute('data-size') === chosenSize));
      });
      document.querySelectorAll('.col-opt').forEach(function (b) {
        b.setAttribute('aria-pressed', String(b.getAttribute('data-colour') === chosenColour));
      });
      document.getElementById('pdpBuy').textContent = t('buy_now');
      document.getElementById('pdpAdd').textContent = t('add_to_cart');
    }
    window.GZ_pdpRerender = paint;

    document.querySelectorAll('.size').forEach(function (b) {
      b.addEventListener('click', function () { chosenSize = b.getAttribute('data-size'); paint(); });
    });
    document.querySelectorAll('.col-opt').forEach(function (b) {
      b.addEventListener('click', function () {
        var col = b.getAttribute('data-colour');
        if (!col || col === chosenColour) return;
        chosenColour = col;
        paint();
        paintThumbs(col, 0);
        swapTo(fullOf(stemForColour(col), 0), altOf(col, 0));
      });
    });
    function add(goCheckout) {
      if (!chosenSize) {
        toast(t('select_size'));
        var sb = document.getElementById('sizeBlock');
        sb.classList.remove('needs'); void sb.offsetWidth; sb.classList.add('needs');
        sb.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
      var stem = stemForColour(chosenColour);
      var prev = Store.count();
      Store.add({ id: p.id, slug: p.slug, href: p.href || '', name: p.name, price: p.price, old: p.old || 0, img: stem, size: chosenSize, colour: chosenColour, qty: 1 });
      if (goCheckout) { location.href = url('checkout'); return; }
      toast(t('added'));
      flashAdded(document.getElementById('pdpAdd'));
      holdBadge(prev);
      flyToCart({ src: imgUrl(stem, 'card'), from: document.getElementById('pdpAdd'), then: function () { Store.sync(); pulseCart(); } });
    }
    document.getElementById('pdpAdd').addEventListener('click', function () { add(false); });
    document.getElementById('pdpBuy').addEventListener('click', function () { add(true); });

    var modal = document.getElementById('sizeModal');
    document.getElementById('openSizeGuide').addEventListener('click', function (e) { e.preventDefault(); modal.classList.add('open'); });
    modal.querySelectorAll('[data-close]').forEach(function (b) { b.addEventListener('click', function () { modal.classList.remove('open'); }); });
    modal.querySelector('.modal-bg').addEventListener('click', function () { modal.classList.remove('open'); });
    paint();
  }

  /* ------------------------------------------------------------------- cart */
  /* older carts were written before the original price was stored: backfill it once */
  var cartOldBusy = false;
  function migrateCartOld(then) {
    var c = Store.cart();
    var need = c.some(function (i) { return i.old === undefined; });
    if (!need || cartOldBusy) { if (then) then(false); return; }
    cartOldBusy = true;
    loadData(function (d) {
      var byId = {};
      (d.products || []).forEach(function (p) { byId[p.id] = p; });
      var patched = Store.cart().map(function (i) {
        if (i.old === undefined) { var p = byId[i.id]; i.old = (p && p.old) ? p.old : 0; }
        return i;
      });
      Store.setCart(patched);
      cartOldBusy = false;
      if (then) then(true);
    });
  }

  /* card quick actions: pick size, and colour when there is a choice, then add or buy */
  var __pMap = null, __pMapP = null;
  function productsMap() {
    if (__pMap) return Promise.resolve(__pMap);
    if (!__pMapP) __pMapP = new Promise(function (res, rej) {
      loadData(function (d) {
        __pMap = {};
        (d.products || []).forEach(function (p) { __pMap[p.id] = p; });
        res(__pMap);
      });
    }).catch(function (e) { __pMapP = null; throw e; });
    return __pMapP;
  }
  function prefetchProducts() {
    var run = function () { productsMap().catch(function () {}); };
    if (window.requestIdleCallback) window.requestIdleCallback(run, { timeout: 2500 });
    else setTimeout(run, 900);
  }
  function stemFor(p, colour) {
    if (p && p.gal && colour && p.gal[colour]) return p.gal[colour];
    return (p && p.img && p.img[0]) || '';
  }
  function cartIcon() {
    var sel = ['.hdr-actions a[href$="/cart"]', '.hdr-actions a[href$="/cart/"]', '.hdr-actions a[href$="/cart.html"]'];
    for (var i = 0; i < sel.length; i++) {
      var el = document.querySelector(sel[i]);
      if (el) { var r = el.getBoundingClientRect(); if (r.width > 0) return el; }
    }
    var badge = document.querySelector('[data-cart-count]');
    return badge ? (badge.closest('a') || badge.parentNode) : null;
  }
  /* the item leaves the button, curves up, and lands on the cart icon */
  function flyToCart(opts) {
    var then = opts.then || function () {};
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var anchor = cartIcon();
    if (reduce || !opts.src || !anchor || !opts.from) { then(); return; }
    var b = opts.from.getBoundingClientRect();
    var t = anchor.getBoundingClientRect();
    if (!b.width || !t.width) { then(); return; }
    var w = 64, h = 84;
    var x0 = b.left + b.width / 2 - w / 2, y0 = b.top + b.height / 2 - h / 2;
    var img = document.createElement('img');
    img.className = 'fly-img';
    img.src = opts.src;
    img.alt = '';
    img.setAttribute('aria-hidden', 'true');
    img.style.left = x0 + 'px';
    img.style.top = y0 + 'px';
    img.style.width = w + 'px';
    img.style.height = h + 'px';
    document.body.appendChild(img);
    var dx = (t.left + t.width / 2) - (x0 + w / 2);
    var dy = (t.top + t.height / 2) - (y0 + h / 2);
    var scale = Math.max(0.12, Math.min(0.42, (t.width * 0.9) / w));
    var c1x = dx * 0.18 + (dx < 0 ? -1 : 1) * Math.min(150, Math.abs(dx) * 0.4 + 30);
    var c1y = dy - Math.min(230, Math.abs(dy) * 0.5 + 90);
    var N = 30, frames = [];
    for (var i = 0; i <= N; i++) {
      var p = i / N, q = 1 - p;
      var x = 2 * q * p * c1x + p * p * dx;
      var y = 2 * q * p * c1y + p * p * dy;
      var s = 1 + (scale - 1) * Math.pow(p, 0.75);
      var op = p < 0.86 ? 1 : Math.max(0, 1 - (p - 0.86) / 0.14);
      frames.push({ transform: 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) scale(' + s.toFixed(3) + ')',
                    opacity: String(op.toFixed(2)) });
    }
    var done = false;
    function end() {
      if (done) return;
      done = true;
      if (img.parentNode) img.parentNode.removeChild(img);
      then();
    }
    try {
      var anim = img.animate(frames, { duration: 660, easing: 'cubic-bezier(.34,.05,.36,1)', fill: 'forwards' });
      anim.onfinish = end;
      anim.oncancel = end;
    } catch (e) { end(); return; }
    setTimeout(end, 1000);
  }
  window.GZ.flyToCart = flyToCart;
  function cardFinish(mode, p, size, colour, btn) {
    var prev = Store.count();
    Store.add({ id: p.id, slug: p.slug, href: p.href || '', name: p.name, price: p.price, old: p.old || 0,
      img: stemFor(p, colour), size: size, colour: colour, qty: 1 });
    if (mode === 'buy') { location.href = url('checkout'); return; }
    toast((lang() === 'ar' ? 'اتضافت للسلة — مقاس ' : 'Added — size ') + size + (colour ? ' · ' + cname(colour) : ''));
    holdBadge(prev);
    flyToCart({ src: imgUrl(stemFor(p, colour), 'card'), from: btn, then: function () { Store.sync(); pulseCart(); } });
  }
  function closePickers(except) {
    document.querySelectorAll('.card-pick').forEach(function (el) {
      if (el !== except) { el.hidden = true; el.innerHTML = ''; }
    });
  }
  var __downAct = null, __downT = 0, __downX = 0, __downY = 0;
  function initCardActs() {
    /* remember what was pressed: lazy images can shift the card between the
       tap and the click, and a moved click target used to swallow the tap */
    document.addEventListener('pointerdown', function (ev) {
      __downAct = ev.target && ev.target.closest ? ev.target.closest('[data-cact]') : null;
      __downT = Date.now(); __downX = ev.clientX; __downY = ev.clientY;
    }, true);
    prefetchProducts();
    document.addEventListener('click', function (ev) {
      var btn = ev.target && ev.target.closest ? ev.target.closest('[data-cact]') : null;
      if (!btn && __downAct && Date.now() - __downT < 900 &&
          Math.abs(ev.clientX - __downX) < 16 && Math.abs(ev.clientY - __downY) < 16) btn = __downAct;
      if (!btn) return;
      ev.preventDefault(); ev.stopPropagation();
      var card = btn.closest('.card');
      if (!card) return;
      var mode = btn.getAttribute('data-cact');
      var pid = btn.getAttribute('data-pid');
      var box = card.querySelector('.card-pick');
      if (box && !box.hidden && box.getAttribute('data-mode') === mode) { box.hidden = true; box.innerHTML = ''; return; }
      closePickers(box);
      if (box && !box.hidden) return;
      if (box) {
        box.setAttribute('data-mode', mode);
        box.hidden = false;
        box.innerHTML = '<span class="pk-l">' + (lang() === 'ar' ? 'لحظة…' : 'One moment…') + '</span>';
      }
      productsMap().then(function (map) {
        var p = map[pid];
        if (!p || !box) return;
        var sizes = p.sizes || [], colours = p.colors || [];
        box.setAttribute('data-mode', mode);
        box.hidden = false;
        if (sizes.length === 1 && colours.length === 1) { box.hidden = true; cardFinish(mode, p, sizes[0], colours[0], btn); return; }
        function renderSizes() {
          var stock = p.stock || {};
          box.innerHTML = '<span class="pk-l">' + (lang() === 'ar' ? 'المقاس' : 'Size') + '</span>' +
            sizes.map(function (s) {
              var out = stock[s] === false;
              return '<button type="button" class="pk' + (out ? ' is-out' : '') + '" data-size="' + s + '"' +
                (out ? ' disabled aria-disabled="true" aria-label="' + s + ' — غير متوفر"' : '') + '>' + s + '</button>';
            }).join('');
          box.querySelectorAll('[data-size]').forEach(function (b) {
            b.addEventListener('click', function (e) {
              e.preventDefault(); e.stopPropagation();
              var size = b.getAttribute('data-size');
              if (colours.length > 1) renderColours(size); else { box.hidden = true; box.innerHTML = ''; cardFinish(mode, p, size, colours[0] || '', btn); }
            });
          });
        }
        function renderColours(size) {
          box.innerHTML = '<span class="pk-l">' + (lang() === 'ar' ? 'اللون' : 'Colour') + '</span>' +
            colours.map(function (c) { return '<button type="button" class="pk" data-col="' + c + '"><i class="sw" style="background:' + colourOf(c).hex + '"></i>' + cname(c) + '</button>'; }).join('');
          box.querySelectorAll('[data-col]').forEach(function (b) {
            b.addEventListener('click', function (e) {
              e.preventDefault(); e.stopPropagation();
              box.hidden = true; box.innerHTML = '';
              cardFinish(mode, p, size, b.getAttribute('data-col'), btn);
            });
          });
        }
        renderSizes();
      }).catch(function () {
        if (!box) return;
        box.hidden = false;
        box.innerHTML = '<span class="pk-l">' + (lang() === 'ar' ? 'محتاج نت وصل تاني — جرّبي تاني' : 'Could not load — try again') + '</span>';
      });
    }, true);
  }

  /* nav active state: on a category listing, the category link is the current one */
  function initNavActive() {
    var nav = document.querySelector('.hdr-nav');
    if (!nav) return;
    var cat = null;
    try { cat = new URLSearchParams(location.search).get('cat'); } catch (e) {}
    if (!cat) return;
    nav.querySelectorAll('a').forEach(function (a) {
      a.classList.remove('active');
      if (a.getAttribute('data-navcat') === cat) a.classList.add('active');
    });
  }

  function initCart() {
    var wrap = document.getElementById('cartLines');
    if (!wrap) return;
    if (Store.cart().some(function (i) { return i.old === undefined; })) {
      migrateCartOld(function (changed) { if (changed) initCart(); });
    }
    var cart = Store.cart();
    var emptyEl = document.getElementById('cartEmpty');
    var layoutEl = document.getElementById('cartLayout');
    if (!cart.length) {
      emptyEl.hidden = false; layoutEl.hidden = true; return;
    }
    emptyEl.hidden = true; layoutEl.hidden = false;
    wrap.innerHTML = cart.map(function (it, i) {
      var nm = it.name[lang()] || it.name.ar;
      var was = (it.old && it.old > it.price) ? it.old : 0;
      var tag = was ? '<span class="li-tag">' + (lang() === 'ar' ? 'خصم' : 'Sale') + '</span>' : '';
      var priceBlock = was
        ? '<span class="li-was">' + money(was * it.qty) + '</span>' +
          '<span class="li-price">' + money(it.price * it.qty) + '</span>' +
          '<span class="li-save">' + (lang() === 'ar' ? 'توفير ' : 'save ') + money((was - it.price) * it.qty) + '</span>'
        : '<span class="li-price">' + money(it.price * it.qty) + '</span>';
      return '<div class="line-item' + (was ? ' has-disc' : '') + '">' +
        '<a class="li-img" href="' + (it.href || (url('p/') + it.slug + '/')) + '"><img src="' + imgUrl(it.img, 'card') + '" width="78" height="104" alt="' + esc(nm) + '" loading="lazy"></a>' +
        '<div class="li-main"><a class="li-name" href="' + (it.href || (url('p/') + it.slug + '/')) + '">' + esc(nm) + tag + '</a>' +
        '<span class="li-opt">' + t('size') + ': <b class="code" dir="ltr">' + esc(it.size) + '</b>' +
        (it.colour ? ' · ' + t('colour') + ': ' + esc(cname(it.colour)) : '') +
        (it.id ? ' · ' + t('product_code') + ': <b class="code" dir="ltr">' + pcode(it.id) + '</b>' : '') + '</span>' +
        '<div class="li-bottom"><div class="qty"><button data-dec="' + i + '" aria-label="-">−</button><span>' + num(it.qty) + '</span><button data-inc="' + i + '" aria-label="+">+</button></div>' +
        '<button class="li-remove" data-del="' + i + '">' + t('remove') + '</button>' +
        '<span class="li-prices">' + priceBlock + '</span></div></div></div>';
    }).join('');
    wrap.querySelectorAll('[data-inc]').forEach(function (b) {
      b.addEventListener('click', function () { Store.setQty(+b.getAttribute('data-inc'), Store.cart()[+b.getAttribute('data-inc')].qty + 1); initCart(); });
    });
    wrap.querySelectorAll('[data-dec]').forEach(function (b) {
      b.addEventListener('click', function () { Store.setQty(+b.getAttribute('data-dec'), Store.cart()[+b.getAttribute('data-dec')].qty - 1); initCart(); });
    });
    wrap.querySelectorAll('[data-del]').forEach(function (b) {
      b.addEventListener('click', function () { Store.remove(+b.getAttribute('data-del')); initCart(); });
    });
    var sub = Store.subtotal(), g = Store.gov(), del = Store.delivery();
    document.getElementById('sumSub').textContent = money(sub);
    document.getElementById('sumDel').innerHTML = lang() === 'ar' ? 'بيتحسب عند إتمام الأوردر' : 'calculated at checkout';
    var sumDelEl = document.getElementById('sumDel');
    if (sumDelEl) sumDelEl.classList.add('pending');
    var itemSave = cart.reduce(function (s, i) {
      return s + ((i.old && i.old > i.price) ? (i.old - i.price) * i.qty : 0);
    }, 0);
    var wasSub = cart.reduce(function (s, i) {
      return s + ((i.old && i.old > i.price ? i.old : i.price) * i.qty);
    }, 0);
    var wasRowEl = document.getElementById('sumWas');
    if (wasRowEl) { wasRowEl.parentNode.hidden = itemSave <= 0; wasRowEl.textContent = itemSave > 0 ? money(wasSub) : ''; }
    var itemRowEl = document.getElementById('sumItemDisc');
    if (itemRowEl) { itemRowEl.parentNode.hidden = itemSave <= 0; itemRowEl.textContent = itemSave > 0 ? '−' + money(itemSave) : ''; }
    var cartDisc = discountFor(sub);
    var dRow = document.getElementById('sumDisc');
    if (dRow) {
      dRow.parentNode.hidden = cartDisc === 0;
      dRow.textContent = cartDisc ? '−' + money(cartDisc) : '';
    }
    document.getElementById('sumTotal').textContent = money(sub - cartDisc);
    var note = document.getElementById('freeNote');
    if (note) { note.hidden = true; note.textContent = ''; }
    var co = document.getElementById('goCheckout');
    if (co) co.addEventListener('click', function () { location.href = url('checkout'); });
  }

  /* ------------------------------------------------------------------- favs */
  function initFavs() {
    var grid = document.getElementById('favGrid');
    if (!grid) return;
    loadData(function (d) {
      var ids = Store.favs();
      var items = d.products.filter(function (p) { return ids.indexOf(p.id) > -1; });
      document.getElementById('favEmpty').hidden = items.length > 0;
      grid.innerHTML = items.map(cardHTML).join('');
      bindFavs(grid);
      reveal(grid);
      grid.addEventListener('click', function () { setTimeout(function () { initFavs(); }, 30); });
    });
  }

  /* --------------------------------------------------------------- checkout */
  /* -------------------------------------------- saved delivery details */
  var SAVED_DELIVERY = 'gz_delivery';
  function savedDelivery() {
    try { var raw = localStorage.getItem(SAVED_DELIVERY); return raw ? JSON.parse(raw) : null; }
    catch (e) { return null; }
  }
  function saveDelivery(obj) { try { localStorage.setItem(SAVED_DELIVERY, JSON.stringify(obj)); } catch (e) {} }
  function clearDelivery() { try { localStorage.removeItem(SAVED_DELIVERY); } catch (e) {} }

  /* ------------------------------------------- browser push notifications */
  function urlB64ToU8(base64) {
    var pad = '='.repeat((4 - base64.length % 4) % 4);
    var s = (base64 + pad).replace(/-/g, '+').replace(/_/g, '/');
    var raw = atob(s), out = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }
  var Push = {
    ready: function () {
      return ('serviceWorker' in navigator) && ('PushManager' in window) && ('Notification' in window);
    },
    reg: function () {
      return navigator.serviceWorker.register('/sw.js', { scope: '/' })
        .then(function () { return navigator.serviceWorker.ready; });
    },
    key: function () {
      return fetch('/api/push/key', { cache: 'no-store' })
        .then(function (r) { return r.json(); })
        .then(function (j) { if (!j || !j.ok || !j.key) throw new Error('nokey'); return j.key; });
    },
    enable: function (opts) {
      if (!Push.ready()) return Promise.reject(new Error('unsupported'));
      var ask = Notification.permission === 'granted'
        ? Promise.resolve('granted')
        : Notification.requestPermission();
      return ask.then(function (perm) {
        if (perm !== 'granted') throw new Error('denied');
        return Push.reg();
      }).then(function (reg) {
        return Push.key().then(function (key) {
          return reg.pushManager.getSubscription().then(function (have) {
            if (have) return have;
            return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64ToU8(key) });
          });
        });
      }).then(function (sub) {
        var body = sub.toJSON ? sub.toJSON() : sub;
        return fetch('/api/push/subscribe', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            role: (opts && opts.role) || 'customer',
            order_id: (opts && opts.order) || '',
            phone: (opts && opts.phone) || '',
            subscription: body
          })
        }).then(function (r) { return r.json(); }).then(function (j) {
          if (!j || !j.ok) throw new Error((j && j.error) || 'subscribe');
          return sub;
        });
      });
    }
  };

  // one card, two places: the confirmation screen and the track page
  function mountPushCard(host, orderId, phone) {
    if (!host || !Push.ready() || !orderId) return;
    var old = document.getElementById('pushCard');
    if (old && old.parentNode) old.parentNode.removeChild(old);
    var ar = lang() === 'ar';
    var box = document.createElement('section');
    box.id = 'pushCard';
    box.className = 'push-card';
    box.innerHTML =
      '<div class="push-ico" aria-hidden="true">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M18 8a6 6 0 1 0-12 0c0 7-3 8-3 8h18s-3-1-3-8"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></svg></div>' +
      '<div class="push-txt"><b>' + (ar ? 'تنبيهات الأوردر على المتصفح' : 'Order alerts in this browser') + '</b>' +
      '<span>' + (ar ? 'هنبلّغك هنا أول ما الأوردر يتغيّر — من غير رسايل ولا واتساب.'
        : 'We will tell you here when your order changes.') + '</span></div>' +
      '<button type="button" class="push-btn">' + (ar ? 'فعّل التنبيهات' : 'Turn on alerts') + '</button>';
    host.parentNode.insertBefore(box, host.nextSibling);
    var btn = box.querySelector('.push-btn');
    var say = function (text, cls) {
      if (cls) box.classList.add(cls);
      box.querySelector('.push-txt span').textContent = text;
    };
    btn.addEventListener('click', function () {
      btn.disabled = true; btn.textContent = ar ? 'بنجهّز…' : 'Setting up…';
      Push.enable({ order: orderId, phone: phone }).then(function () {
        box.classList.add('is-on');
        btn.textContent = ar ? 'مفعّلة ✓' : 'On ✓';
        say(ar ? 'تمام. هنبلّغك هنا بأي تغيير على الأوردر.' : 'Done. We will alert you here.', 'is-ok');
      }).catch(function (e) {
        btn.disabled = false;
        btn.textContent = ar ? 'حاولي تاني' : 'Try again';
        var code = String((e && e.message) || '');
        if (code === 'denied') {
          say(ar ? 'المتصفح رفض الإشعارات. افتحيها من إعدادات الموقع في المتصفح، أو تابعي الأوردر من صفحة التتبع.'
            : 'Notifications are blocked in this browser.', 'is-warn');
        } else if (code === 'unsupported') {
          say(ar ? 'المتصفح ده مش بيدعم الإشعارات. على الآيفون ضيفي المتجر للشاشة الرئيسية الأول.'
            : 'This browser does not support alerts.', 'is-warn');
        } else {
          say(ar ? 'معرفناش نفعّلها دلوقتي. جرّبي تاني بعد شوية.' : 'Could not turn on alerts just now.', 'is-warn');
        }
      });
    });
  }

  function initCheckout() {
    var form = document.getElementById('checkoutForm');
    if (!form) return;
    if (Store.cart().some(function (i) { return i.old === undefined; })) {
      migrateCartOld(function (changed) { if (changed) location.reload(); });
    }
    var cart = Store.cart();
    if (!cart.length) { location.replace(url('cart')); return; }
    var govSel = form.querySelector('[name=governorate]');
    var govPlaceholder = lang() === 'ar' ? 'اختاري المحافظة' : 'Choose your governorate';
    govSel.innerHTML = '<option value="">' + govPlaceholder + '</option>' + CONFIG.governorates.map(function (g) {
      return '<option value="' + g.key + '">' + esc(g[lang()] || g.ar) + '</option>';
    }).join('');
    govSel.value = Store.gov() || '';
    var SAVED = savedDelivery();
    if (SAVED && SAVED.gov && !govSel.value) govSel.value = SAVED.gov;

    /* city select depends on the governorate: only its own cities and centres */
    var citySel = form.querySelector('[name=city]');
    var cityHint = document.getElementById('coCityHint');
    var GEO = null;
    function cityList(key) {
      return (GEO && GEO[key] && GEO[key].cities) || null;
    }
    function fillCities(keep) {
      if (!citySel) return;
      var list = cityList(govSel.value);
      var ph = t('city_choose');
      if (!list) {
        citySel.innerHTML = '<option value="">' + esc(ph) + '</option>';
        citySel.disabled = true;
        citySel.value = '';
        if (cityHint) cityHint.hidden = false;
        return;
      }
      citySel.innerHTML = '<option value="">' + esc(ph) + '</option>' + list.map(function (c) {
        return '<option value="' + esc(c) + '">' + esc(c) + '</option>';
      }).join('');
      citySel.disabled = false;
      if (cityHint) cityHint.hidden = true;
      if (keep && list.indexOf(keep) >= 0) citySel.value = keep;
    }
    // if the list cannot be fetched the field falls back to free text so orders never block
    fetchT(url('data/geo.json'), { method: 'GET' }, 8000).then(function (r) { return r.json(); }).then(function (j) {
      GEO = (j && j.governorates) || null;
      fillCities((citySel && citySel.value) || (SAVED && SAVED.city) || '');
    }).catch(function () {
      if (!citySel) return;
      var inp = document.createElement('input');
      inp.id = 'f-city'; inp.name = 'city'; inp.type = 'text'; inp.required = true;
      inp.setAttribute('autocomplete', 'address-level2');
      citySel.parentNode.replaceChild(inp, citySel);
      citySel = inp;
      if (cityHint) cityHint.hidden = true;
    });
    fillCities('');
    if (SAVED) {
      ['name', 'phone', 'phone2', 'street', 'building', 'floor', 'apartment', 'area', 'landmark', 'notes']
        .forEach(function (n) {
          var el = form.querySelector('[name=' + n + ']');
          if (el && SAVED[n]) el.value = SAVED[n];
        });
      var note = document.getElementById('savedNote');
      if (!note) {
        note = document.createElement('div');
        note.id = 'savedNote';
        note.className = 'saved-note';
        form.parentNode.insertBefore(note, form);
      }
      note.innerHTML = '<span>' + (lang() === 'ar'
        ? 'عبّينا بياناتك المحفوظة على الجهاز ده — تعدّلي أي حاجة عادي.'
        : 'We filled in the details saved on this device.') + '</span>' +
        '<button type="button" class="saved-clear">' + (lang() === 'ar' ? 'امسحيها' : 'Clear') + '</button>';
      note.querySelector('.saved-clear').addEventListener('click', function () {
        clearDelivery();
        ['name', 'phone', 'phone2', 'street', 'building', 'floor', 'apartment', 'area', 'landmark', 'notes']
          .forEach(function (n) {
            var el = form.querySelector('[name=' + n + ']');
            if (el) el.value = '';
          });
        if (note.parentNode) note.parentNode.removeChild(note);
      });
    }
    var sub = Store.subtotal(), del = 0, tot = 0, disc = 0, coupon = null;
    var val = function (n) { var el = form.querySelector('[name=' + n + ']'); return el ? el.value.trim() : ''; };
    var netGoods = 0;   // sub minus both discounts, recomputed in recalc
    var couponInput = document.getElementById('couponCode');
    var couponMsg = document.getElementById('couponMsg');
    var couponApply = document.getElementById('couponApply');
    var couponClear = document.getElementById('couponClear');
    function couponSay(text, kind) {
      if (!couponMsg) return;
      couponMsg.textContent = text;
      couponMsg.hidden = false;
      couponMsg.className = 'coupon-msg ' + (kind || '');
    }
    function couponValue() {
      if (!coupon) return 0;
      return Math.min(coupon.discount, sub);
    }
    function recalc() {
      var picked = !!govSel.value;
      del = picked ? shippingFee(govSel.value) : 0;
      disc = discountFor(sub);
      netGoods = Math.max(0, sub - disc - couponValue());
      tot = netGoods + del;
      var cRow = document.getElementById('coCouponRow');
      var cEl = document.getElementById('coCoupon');
      if (cEl) {
        cRow.hidden = !coupon;
        cEl.textContent = coupon ? '−' + money(couponValue()) : '';
      }
      document.getElementById('coSub').textContent = money(sub);
      var delEl = document.getElementById('coDel');
      delEl.textContent = picked ? money(del) : (lang() === 'ar' ? 'بيتحسب بعد اختيار المحافظة' : 'calculated once you pick a governorate');
      delEl.classList.toggle('pending', !picked);
      var dEl = document.getElementById('coDisc');
      if (dEl) { dEl.parentNode.hidden = disc === 0; dEl.textContent = disc ? '−' + money(disc) : ''; }
      var itemSave = cart.reduce(function (s, i) {
        return s + ((i.old && i.old > i.price) ? (i.old - i.price) * i.qty : 0);
      }, 0);
      var isEl = document.getElementById('coItemDisc');
      var wasSub = cart.reduce(function (s, i) {
        return s + ((i.old && i.old > i.price ? i.old : i.price) * i.qty);
      }, 0);
      if (isEl) {
        isEl.parentNode.hidden = itemSave <= 0;
        isEl.textContent = itemSave > 0 ? '−' + money(itemSave) : '';
      }
      var wasEl = document.getElementById('coWas');
      if (wasEl) {
        wasEl.parentNode.hidden = itemSave <= 0;
        wasEl.textContent = itemSave > 0 ? money(wasSub) : '';
      }
      document.getElementById('coTotal').textContent = money(tot);
      var totRow = document.getElementById('coTotal') && document.getElementById('coTotal').parentNode;
      if (totRow) {
        var note = totRow.querySelector('.tot-note');
        if (!picked) {
          if (!note) { note = document.createElement('span'); note.className = 'tot-note'; totRow.appendChild(note); }
          note.textContent = lang() === 'ar' ? '(بدون الشحن)' : '(excl. delivery)';
        } else if (note) { note.remove(); }
      }
      document.getElementById('coCount').textContent = num(Store.count());
      var tsel = document.getElementById('f-time');
      if (tsel && !tsel.options.length) {
        [['any', t('t_any')], ['morning', t('t_morning')], ['afternoon', t('t_afternoon')], ['evening', t('t_evening')]]
          .forEach(function (o) { var op = document.createElement('option'); op.value = o[0]; op.textContent = o[1]; tsel.appendChild(op); });
      }
      var zn = document.getElementById('coZone');
      if (zn) zn.textContent = govSel.value ? zoneName(govSel.value) : (lang() === 'ar' ? 'هيتحدد بعد اختيار المحافظة' : 'set once you pick a governorate');
      var listEl = document.getElementById('coItems');
      if (listEl) {
        var MAX = 6, shown = cart.slice(0, MAX);
        listEl.innerHTML = shown.map(function (i) {
          var nm = (i.name && (i.name[lang()] || i.name.ar)) || '';
          var optHtml = t('size') + ': <b class="code" dir="ltr">' + esc(i.size) + '</b>';
          if (i.colour) optHtml += ' · ' + t('colour') + ': ' + esc(cname(i.colour));
          if (i.id) optHtml += ' · ' + t('product_code') + ': <b class="code" dir="ltr">' + pcode(i.id) + '</b>';
          optHtml += ' · ×' + num(i.qty);
          var wasPrice = i.old && i.old > i.price ? i.old : 0;
          var saving = wasPrice ? (wasPrice - i.price) * i.qty : 0;
          var tag = wasPrice
            ? '<span class="ci-tag">' + (lang() === 'ar' ? 'خصم' : 'Sale') + '</span>'
            : '';
          var priceBlock = wasPrice
            ? '<span class="ci-was">' + money(wasPrice * i.qty) + '</span>' +
              '<b class="ci-p">' + money(i.price * i.qty) + '</b>' +
              '<span class="ci-save">' + (lang() === 'ar' ? 'توفير ' : 'save ') + money(saving) + '</span>'
            : '<b class="ci-p">' + money(i.price * i.qty) + '</b>';
          return '<li' + (wasPrice ? ' class="has-disc"' : '') + '>' +
            '<img src="' + imgUrl(i.img, 'card') + '" width="38" height="48" alt="" loading="lazy">' +
            '<div><span class="ci-n">' + esc(nm) + tag + '</span><span class="ci-o">' + optHtml + '</span></div>' +
            '<div class="ci-prices">' + priceBlock + '</div></li>';
        }).join('');
        var moreEl = document.getElementById('coMore');
        if (moreEl) {
          var extra = cart.length - shown.length;
          moreEl.hidden = extra <= 0;
          if (extra > 0) moreEl.textContent = lang() === 'ar'
            ? '+' + num(extra) + ' ' + t('more_items')
            : '+' + extra + ' ' + t('more_items');
        }
      }
    }
    govSel.addEventListener('change', function () { Store.setGov(govSel.value); fillCities(''); recalc(); });

    // one clear Arabic line per reason the dashboard reports, never a blanket "not valid"
    // the dashboard sends its own Arabic message per case; show it as-is.
    // the wording below is only a safety net for a reply that arrives without one.
    function knownPhone() {
      try {
        var el = document.getElementById('f-phone');
        var v = (el && el.value) || '';
        if (!v) { try { v = localStorage.getItem('g_phone') || ''; } catch (e) { v = ''; } }
        if (!v) {
          try {
            var tr = JSON.parse(localStorage.getItem('g_track') || 'null');
            v = (tr && tr.phone) || '';
          } catch (e) { v = ''; }
        }
        return String(v).replace(/[^0-9]/g, '');
      } catch (e) { return ''; }
    }
    function couponError(j, sub, status) {
      if (j && typeof j.message === 'string' && j.message.trim()) return j.message.trim();
      var why = String((j && (j.error || j.reason || j.code_error)) || '').toLowerCase().replace(/[\s-]+/g, '_');
      if (!why && status === 404) why = 'notfound';
      var num = function (v) { return Math.max(0, Math.round(+v || 0)); };
      var min = num(j && (j.min || j.min_order || j.minimum));
      var max = num(j && (j.max || j.max_order || j.maximum));
      var short = num(j && (j.short || j.shortfall || j.missing || j.remaining || j.needed || j.amount_needed));
      if (!short && min && sub < min) short = min - sub;
      var over = num(j && (j.over || j.excess || j.amount_over));
      if (!over && max && sub > max) over = sub - max;
      var groups = {
        notfound: ['notfound', 'not_found', 'bad', 'bad_code', 'invalid', 'invalid_code', 'unknown', 'unknown_code', 'code', 'no_code'],
        off: ['off', 'stopped', 'inactive', 'disabled', 'paused', 'offline', 'suspended'],
        expired: ['expired', 'expire', 'ended', 'past', 'too_late'],
        notstarted: ['notstarted', 'not_started', 'not_yet', 'not_active', 'scheduled', 'upcoming', 'early', 'pending', 'before_start'],
        used_up: ['used_up', 'exhausted', 'limit_reached', 'max_uses', 'usage_limit'],
        used_before: ['used_before', 'used', 'already_used', 'redeemed'],
        min: ['min', 'minimum', 'below_min', 'min_order', 'under_min', 'below_minimum', 'min_subtotal'],
        max: ['max', 'maximum', 'above_max', 'max_order', 'over_max', 'above_maximum', 'max_subtotal']
      };
      var kind = '';
      Object.keys(groups).forEach(function (k) {
        if (!kind && groups[k].indexOf(why) > -1) kind = k;
      });
      if (kind === 'notfound') return 'الكود ده مش موجود، راجعي الكود تاني';
      if (kind === 'off') return 'الكود ده متوقف دلوقتي ومش شغال';
      if (kind === 'expired') return 'الكود ده انتهت صلاحيته';
      if (kind === 'notstarted') return 'الكود ده لسه ما بدأش، جرّبي بعدين';
      if (kind === 'used_up') return 'الكود ده خلص عدد مرات الاستخدام';
      if (kind === 'used_before') return 'انت استخدمت الكود ده قبل كده';
      if (kind === 'min') {
        return short ? 'زوّدي ' + money(short) + (min ? ' — الكوبون يشتغل من ' + money(min) : ' عشان الكوبون يشتغل')
                     : (min ? 'الكوبون ده يشتغل من ' + money(min) : 'قيمة الأوردر أقل من الحد الأدنى للكوبون');
      }
      if (kind === 'max') {
        return 'الكوبون ده لطلبات لحد ' + money(max) + (over ? ' — الأوردر أكبر من الحد بـ ' + money(over) : '');
      }
      return 'مش عرفنا نتحقق من الكود، جرّبي تاني';
    }
    if (couponApply) {
      couponApply.addEventListener('click', function () {
        var code = String((couponInput && couponInput.value) || '').trim().toUpperCase();
        if (!code) { couponSay('اكتبي كود الخصم الأول', 'bad'); return; }
        var label = couponApply.textContent;
        couponApply.disabled = true;
        couponApply.textContent = 'بنتأكد…';
        function done() { couponApply.disabled = false; couponApply.textContent = label; }
        var ask = { code: code, subtotal: sub };
        var ph = knownPhone();
        if (ph) ask.phone = ph;
        fetchT(CONFIG.couponEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(ask)
        }, 9000).then(function (r) {
          return r.json().catch(function () { return null; }).then(function (j) { return { j: j, status: r.status }; });
        })
          .then(function (res) {
            var j = res.j;
            done();
            if (!j || j.ok !== true) {
              var msg = couponError(j, sub, res.status);
              coupon = null;
              couponSay(msg, 'bad');
              if (couponClear) couponClear.hidden = true;
              recalc();
              return;
            }
            coupon = { code: j.code || code, discount: Math.max(0, Math.round(+j.discount || 0)) };
            couponSay('اتطبق كود ' + coupon.code + ' — خصم ' + money(couponValue()), 'ok');
            if (couponClear) couponClear.hidden = false;
            recalc();
          })
          .catch(function () { done(); couponSay('حصلت مشكلة في الاتصال، جرّبي تاني', 'bad'); });
      });
    }
    if (couponInput) {
      couponInput.addEventListener('input', function () {
        if (couponMsg && !couponMsg.hidden) { couponMsg.hidden = true; couponMsg.textContent = ''; }
      });
    }
    var preCode = (qs('coupon') || '').trim().toUpperCase();
    if (preCode && couponInput) {
      couponInput.value = preCode;
      setTimeout(function () { if (couponApply) couponApply.click(); }, 80);
    }
    if (couponClear) {
      couponClear.addEventListener('click', function () {
        coupon = null;
        if (couponInput) couponInput.value = '';
        if (couponMsg) couponMsg.hidden = true;
        couponClear.hidden = true;
        recalc();
      });
    }
    Store.setGov(govSel.value);
    recalc();
    document.addEventListener('gz:lang', recalc);

    function fail(field, key) {
      field.classList.add('invalid');
      var e = field.querySelector('.err');
      if (e) e.textContent = t(key);
    }
    function fieldOk(f) {
      var i = f.querySelector('input,textarea,select');
      if (!i) return true;
      var n = i.getAttribute('name');
      var val = (i.value || '').trim();
      if (n === 'phone' || n === 'phone2') {
        if (!val) return n === 'phone2';
        return /^(01[0125]\d{8}|\+?201[0125]\d{8})$/.test(val.replace(/[^\d+]/g, ''));
      }
      if (n === 'name') return val.length >= 3;
      if (n === 'street') return val.length >= 3;
      if (n === 'city') {
        if (val.length < 2) return false;
        if (i.tagName === 'SELECT') {
          var list = cityList(govSel.value);
          if (list && list.indexOf(val) < 0) return false;
        }
        return true;
      }
      if (n === 'area') return val.length >= 2;
      if (n === 'building') return val.length >= 1;
      return !!val;
    }
    function revalidate(ev) {
      var f = ev.target.closest ? ev.target.closest('.field') : null;
      if (!f || !f.classList.contains('invalid')) return;
      if (fieldOk(f)) f.classList.remove('invalid');
    }
    form.addEventListener('input', revalidate);
    form.addEventListener('change', revalidate);
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      form.querySelectorAll('.field').forEach(function (f) { f.classList.remove('invalid'); });
      var name = form.querySelector('[name=name]'), phone = form.querySelector('[name=phone]'),
          address = form.querySelector('[name=address]'),
          notes = form.querySelector('[name=notes]'), hp = form.querySelector('[name=website]');
      var bad = false;
      if (name.value.trim().length < 3) { fail(name.closest('.field'), 'name_short'); bad = true; }
      var ph = phone.value.replace(/[^\d+]/g, '');
      if (!/^(01[0125]\d{8}|\+?201[0125]\d{8})$/.test(ph)) { fail(phone.closest('.field'), 'phone_invalid'); bad = true; }
      var v = function (n) { var el = form.querySelector('[name=' + n + ']'); return el ? el.value.trim() : ''; };
      if (v('city').length < 2) { fail(form.querySelector('[name=city]').closest('.field'), 'required'); bad = true; }
      else if (citySel && citySel.tagName === 'SELECT' && cityList(govSel.value) && cityList(govSel.value).indexOf(v('city')) < 0) {
        fail(form.querySelector('[name=city]').closest('.field'), 'city_from_list'); bad = true;
      }
      if (v('area').length < 2) { fail(form.querySelector('[name=area]').closest('.field'), 'required'); bad = true; }
      if (v('street').length < 3) { fail(form.querySelector('[name=street]').closest('.field'), 'required'); bad = true; }
      if (v('building').length < 1) { fail(form.querySelector('[name=building]').closest('.field'), 'required'); bad = true; }
      if (v('phone2')) {
        var ph2 = v('phone2').replace(/[^\d+]/g, '');
        if (!/^(01[0125]\d{8}|\+?201[0125]\d{8})$/.test(ph2)) {
          fail(form.querySelector('[name=phone2]').closest('.field'), 'phone_invalid'); bad = true;
        }
      }
      if (!govSel.value) { fail(govSel.closest('.field'), 'required'); bad = true; }
      else { govSel.closest('.field').classList.remove('invalid'); }
      form.querySelectorAll('.field.invalid').forEach(function (f) { if (fieldOk(f)) f.classList.remove('invalid'); });
      if (hp.value) {   // trap for bots, but a real autofill must hear about it
        hp.value = '';
        toast(lang() === 'ar' ? 'في حقل اتعبّى لوحده — امسحيه وابعتيه تاني'
                              : 'One field filled itself in — clear it and submit again');
        return;
      }
      if (bad) {
        var firstBad = form.querySelector('.invalid input, .invalid textarea, .invalid select');
        if (firstBad) firstBad.focus();
        var anyBad = form.querySelector('.field.invalid');
        if (anyBad) anyBad.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }

      var orderId = 'GZ-' + Date.now().toString(36).toUpperCase().slice(-6);
      var payload = {
        token: CONFIG.orderToken,
        order_id: orderId,
        name: name.value.trim(),
        phone: ph,
        address: [val('street'), val('building') ? 'عمارة ' + val('building') : '', val('floor') ? 'دور ' + val('floor') : '',
                  val('apartment') ? 'شقة ' + val('apartment') : '', val('area'), val('city'),
                  val('landmark') ? '(' + val('landmark') + ')' : ''].filter(Boolean).join('، '),
        city: gname(govSel.value),
        governorate: gname(govSel.value),
        zone: val('area'),
        city_name: val('city'),
        street: val('street'),
        building: val('building'),
        floor: val('floor'),
        apartment: val('apartment'),
        landmark: val('landmark'),
        phone2: val('phone2'),
        delivery_time: (function () { var s = document.getElementById('f-time');
          return s && s.selectedIndex >= 0 ? s.options[s.selectedIndex].textContent.trim() : ''; })(),
        shipping_fee: del,
        notes: notes.value.trim(),
        itemsText: cart.map(function (i, n) {
          var nm = i.name[lang()] || i.name.ar;
          return (n + 1) + ') ' + nm + ' — ' + t('size') + ': ' + i.size +
            (i.colour ? ' — ' + t('colour') + ': ' + cname(i.colour) : '') +
            ' — ' + t('qty') + ': ' + i.qty + ' — ' + money(i.price * i.qty);
        }).join('\n'),
        item_count: Store.count(),
        // the sheet script only accepts total === subtotal + delivery, so the goods figure it
        // receives is the amount actually payable after both discounts; the discount itself is
        // written into the items text so the row still explains the difference
        subtotal: sub, discount: disc + couponValue(), delivery: del, total: tot,
        coupon_code: coupon ? coupon.code : '',
        coupon_discount: coupon ? couponValue() : 0,
        payment: 'cash_on_delivery',
        lang: lang(),
        website: ''
      };
      if (disc || couponValue()) {
        payload.itemsText += '\n' + 'خصم' + (coupon ? ' (كود ' + coupon.code + ')' : '') + ': −' + money(disc + couponValue());
      }
      var btn = document.getElementById('placeOrder');
      btn.disabled = true; btn.textContent = t('placing');
      var errBox = document.getElementById('orderError');
      errBox.hidden = true;

      function done(id) {
        if (coupon && coupon.code) {
          // best effort: the order already exists, a failed redeem must not block the customer
          fetchT(CONFIG.couponRedeemEndpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code: coupon.code, order_id: id, phone: (payload.phone || '').replace(/[^0-9]/g, '') })
          }, 6000).catch(function () {});
        }
        try { if (payload.phone) localStorage.setItem('g_phone', String(payload.phone).replace(/[^0-9]/g, '')); } catch (e) {}
        saveDelivery({
          name: payload.name, phone: payload.phone, phone2: payload.phone2,
          gov: govSel.value, city: val('city'), area: val('area'), street: val('street'),
          building: val('building'), floor: val('floor'), apartment: val('apartment'),
          landmark: val('landmark'), notes: payload.notes
        });
        var record = { id: id, at: new Date().toISOString(), items: cart, sub: sub, disc: disc, del: del, total: tot,
          extra: coupon ? couponValue() : 0, coupon: coupon ? coupon.code : '',
          name: payload.name, phone: payload.phone, address: payload.address, city: payload.city, gov: payload.governorate, lang: lang() };
        sessionStorage.setItem('g_last_order', JSON.stringify(record));
        try { localStorage.setItem('g_order_' + id, JSON.stringify(record)); } catch (e) {}
        Store.setCart([]);
        location.href = url('order') + '?id=' + encodeURIComponent(id);
      }
      function failed() {
        btn.disabled = false; btn.textContent = t('place_order');
        errBox.hidden = false;
        errBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      if (!CONFIG.orderEndpoint) { failed(); return; }
      fetch(CONFIG.orderEndpoint, {
        method: 'POST', mode: 'cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
      }).then(function (r) { return r.json(); }).then(function (res) {
        if (res && res.ok && res.order_id) { done(res.order_id); return; }
        if (res && res.error === 'city_gov') {
          errBox.textContent = t('city_mismatch');
          var cf = form.querySelector('[name=city]');
          if (cf) { cf.closest('.field').classList.add('invalid'); cf.value = ''; }
        }
        failed();
      }).catch(failed);
    });
  }



  /* ------------------------------------------------------- product reviews */
  function initReviews() {
    var data = document.getElementById('pdpData');
    if (!data) return;
    var prod;
    try { prod = JSON.parse(data.textContent); } catch (e) { return; }
    var pid = prod.id || prod.slug;
    if (!pid) return;
    var host = data.closest('section') || data.parentNode;
    var wrap = document.createElement('section');
    wrap.className = 'rv';
    wrap.innerHTML =
      '<style>' +
      '.rv{margin:44px auto 8px;max-width:980px;padding:0 18px}' +
      '.rv-h{display:flex;align-items:baseline;gap:10px;margin:0 0 6px;font-family:var(--font-display);font-size:19px;font-weight:800;color:var(--ink)}' +
      '.rv-avg{display:flex;align-items:center;gap:8px;color:var(--muted);font-size:13px;margin-bottom:18px}' +
      '.rv-stars{color:#C39B4E;letter-spacing:2px;font-size:15px}' +
      '.rv-list{display:grid;gap:12px;margin:0 0 22px}' +
      '.rv-item{border:1px solid var(--line);border-radius:16px;padding:14px 16px;background:var(--surface)}' +
      '.rv-top{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:6px}' +
      '.rv-date{font-size:11.5px;color:var(--muted)}' +
      '.rv-body{margin:0;font-size:14px;color:var(--ink-2);line-height:1.75}' +
      '.rv-reply{margin:10px 0 0;padding:10px 12px;border-radius:12px;background:var(--brand-soft);font-size:13px;color:var(--ink)}' +
      '.rv-reply b{display:block;font-size:11.5px;color:var(--brand);margin-bottom:2px}' +
      '.rv-form{border:1px solid var(--line);border-radius:18px;padding:18px;background:var(--surface);display:grid;gap:10px}' +
      '.rv-form h3{margin:0;font-size:15px;font-weight:700;color:var(--ink)}' +
      '.rv-row{display:grid;gap:10px;grid-template-columns:1fr 1fr}' +
      '@media(max-width:560px){.rv-row{grid-template-columns:1fr}}' +
      '.rv input,.rv textarea{width:100%;border:1px solid var(--line);border-radius:12px;padding:11px 13px;font-family:var(--font-ar);font-size:14px;background:#fff;color:var(--ink)}' +
      '.rv textarea{min-height:88px;resize:vertical}' +
      '.rv-starpick{display:flex;gap:6px;direction:ltr}' +
      '.rv-starpick button{border:0;background:none;font-size:26px;line-height:1;color:#E0D6CC;cursor:pointer;padding:0 2px}' +
      '.rv-starpick button.on{color:#C39B4E}' +
      '.rv-send{border:0;border-radius:999px;background:var(--brand);color:#FBF7F2;font-family:var(--font-ar);font-weight:700;font-size:14px;padding:13px;cursor:pointer}' +
      '.rv-send[disabled]{opacity:.6}' +
      '.rv-msg{font-size:12.5px;margin:0}.rv-msg.bad{color:var(--warn)}.rv-msg.ok{color:var(--ok)}' +
      '</style>' +
      '<h2 class="rv-h">تقييمات العميلات</h2>' +
      '<div class="rv-avg" id="rvAvg"></div>' +
      '<div class="rv-list" id="rvList"></div>' +
      '<form class="rv-form" id="rvForm">' +
        '<h3>قيّمي القطعة دي</h3>' +
        '<p class="rv-msg" style="color:var(--muted)">اسمك وتقييمك بالنجوم ورأيك. التقييم بينشر بعد المراجعة.</p>' +
        '<div class="rv-row"><input name="name" placeholder="اسمك" autocomplete="name"></div>' +
        '<div class="rv-starpick" id="rvStars"><button type="button" data-v="1">★</button><button type="button" data-v="2">★</button><button type="button" data-v="3">★</button><button type="button" data-v="4">★</button><button type="button" data-v="5">★</button></div>' +
        '<textarea name="body" placeholder="اكتبي رأيك في القطعة (اختياري)"></textarea>' +
        '<button class="rv-send" type="submit">أرسلي التقييم</button>' +
        '<p class="rv-msg" id="rvMsg" hidden></p>' +
      '</form>';
    // sit above the footer, right after the product block
    var foot = document.querySelector('footer');
    if (foot && foot.parentNode) foot.parentNode.insertBefore(wrap, foot);
    else host.parentNode.insertBefore(wrap, host.nextSibling);

    var avgEl = document.getElementById('rvAvg'), listEl = document.getElementById('rvList');
    var form = document.getElementById('rvForm'), msg = document.getElementById('rvMsg');
    var stars = 0, starBox = document.getElementById('rvStars');

    function starRow(n) {
      var out = '';
      for (var i = 1; i <= 5; i++) out += i <= n ? '★' : '☆';
      return out;
    }
    function render(d) {
      var head = document.getElementById('pdpRating');
      if (!d || !d.count) {
        if (head) { head.hidden = true; head.innerHTML = ''; }
        avgEl.innerHTML = '<span class="rv-stars">☆☆☆☆☆</span><span>لسه مفيش تقييمات — كوني أول واحدة</span>';
        listEl.innerHTML = '';
        return;
      }
      if (head) {
        head.hidden = false;
        head.innerHTML = '<span class="star">★</span><b>' + num(d.average) + '</b>' +
          '<span class="count">(' + num(d.count) + ')</span>';
      }
      avgEl.innerHTML = '<span class="rv-stars">' + starRow(Math.round(d.average)) + '</span><b style="color:var(--ink)">' +
        num(d.average) + '</b><span>· ' + num(d.count) + ' تقييم</span>';
      listEl.innerHTML = d.reviews.map(function (r) {
        var dt = new Date(r.created_at);
        return '<div class="rv-item"><div class="rv-top"><span class="rv-stars">' + starRow(r.rating) + '</span>' +
          '<span class="rv-date">' + (r.name ? esc(r.name) + ' · ' : '') +
          dt.toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' }) + '</span></div>' +
          (r.body ? '<p class="rv-body">' + esc(r.body) + '</p>' : '') +
          (r.reply ? '<div class="rv-reply"><b>رد الغزالي</b>' + esc(r.reply) + '</div>' : '') + '</div>';
      }).join('');
    }
    function load() {
      fetchT('/api/reviews?product=' + encodeURIComponent(pid), { method: 'GET' }, 8000)
        .then(function (r) { return r.json(); }).then(render).catch(function () { render(null); });
    }
    load();

    starBox.addEventListener('click', function (ev) {
      var b = ev.target.closest('button');
      if (!b) return;
      stars = Number(b.getAttribute('data-v'));
      [].forEach.call(starBox.children, function (x) { x.classList.toggle('on', Number(x.getAttribute('data-v')) <= stars); });
    });

    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var v = function (n) { var e = form.querySelector('[name=' + n + ']'); return e ? e.value.trim() : ''; };
      function say(text, bad) { msg.textContent = text; msg.hidden = false; msg.className = 'rv-msg ' + (bad ? 'bad' : 'ok'); }
      if (v('name').length < 2) { say('اكتبي اسمك الأول', true); return; }
      if (!stars) { say('اختاري عدد النجوم الأول', true); return; }
      var btn = form.querySelector('.rv-send');
      btn.disabled = true;
      fetchT('/api/review', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ product_id: pid, name: v('name'), rating: stars, body: v('body') })
      }, 12000).then(function (r) { return r.json(); }).then(function (j) {
        btn.disabled = false;
        if (j && j.ok) {
          say('شكرًا! تقييمك وصلنا وهينشر بعد المراجعة.', false);
          form.reset(); stars = 0;
          [].forEach.call(starBox.children, function (x) { x.classList.remove('on'); });
          return;
        }
        var why = j && j.error;
        say({
          name: 'اكتبي اسمك الأول.',
          rating: 'اختاري من نجمة لخمس نجوم.',
          duplicate: 'التقييم ده وصلنا بالفعل، شكرًا!',
          product: 'حصلت مشكلة، جرّبي تاني.'
        }[why] || 'حصلت مشكلة، جرّبي تاني.', true);
      }).catch(function () { btn.disabled = false; say('مش عارفين نوصل، جرّبي تاني', true); });
    });
  }

  /* ----------------------------------------------------- welcome discount */
  function initWelcome() {
    var box = document.getElementById('wlc');
    if (!box) return;
    var form = document.getElementById('wlcForm');
    var email = document.getElementById('wlcEmail');
    var err = document.getElementById('wlcErr');
    var send = document.getElementById('wlcSend');
    var done = document.getElementById('wlcDone');
    var codeEl = document.getElementById('wlcCode');
    var copy = document.getElementById('wlcCopy');
    var fine = document.getElementById('wlcFine');
    var SEEN = 'g_welcome_seen', CODE = 'g_welcome_code';
    var stored = null;
    try { stored = localStorage.getItem(CODE); } catch (e) {}
    // a visitor who already holds a code never sees the popup
    if (stored) return;

    var timer = setTimeout(open, CONFIG.welcomeDelay || 4500);
    function open() {
      var seen = null;
      try { seen = localStorage.getItem(SEEN); } catch (e) {}
      if (seen) return;
      box.hidden = false;
      box.setAttribute('aria-hidden', 'false');
      document.documentElement.classList.add('wlc-open');
      setTimeout(function () { if (email) email.focus({ preventScroll: true }); }, 260);
    }
    function close() {
      box.hidden = true;
      box.setAttribute('aria-hidden', 'true');
      document.documentElement.classList.remove('wlc-open');
      clearTimeout(timer);
      try { localStorage.setItem(SEEN, '1'); } catch (e) {}
    }
    box.addEventListener('click', function (ev) {
      if (ev.target.closest && ev.target.closest('[data-wlc-close]')) close();
    });
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && !box.hidden) close();
    });

    function say(msg) {
      err.textContent = msg;
      err.hidden = !msg;
      if (email) email.classList.toggle('bad', !!msg);
    }
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var v = (email.value || '').trim();
      if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(v)) { say('اكتبي إيميل صحيح'); return; }
      say('');
      send.disabled = true;
      send.textContent = 'بنجهّز الكود…';
      fetchT(CONFIG.welcomeEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: v, source: 'popup' })
      }, 12000).then(function (r) { return r.json(); }).then(function (j) {
        send.disabled = false;
        send.textContent = 'ابعتلي الكود';
        if (!j || !j.ok || !j.code) { say('حصلت مشكلة، جرّبي تاني'); return; }
        showCode(j.code, j.expires_at);
      }).catch(function () {
        send.disabled = false;
        send.textContent = 'ابعتلي الكود';
        say('مش عارفين نوصل، جرّبي تاني');
      });
    });

    function showCode(code, expires) {
      codeEl.textContent = code;
      if (fine) {
        var d = expires ? new Date(expires) : null;
        fine.textContent = 'الكود ده بيتطبق عند الشراء' + (d ? '، وصالح لحد ' + d.toLocaleDateString('ar-EG', { day: 'numeric', month: 'long' }) : '') + '.';
      }
      form.hidden = true;
      done.hidden = false;
      try { localStorage.setItem(CODE, code); localStorage.setItem(SEEN, '1'); } catch (e) {}
    }

    if (copy) {
      copy.addEventListener('click', function () {
        var code = codeEl.textContent || '';
        var ok = function () { copy.textContent = 'اتنسخ'; setTimeout(function () { copy.textContent = 'انسخي الكود'; }, 1600); };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(code).then(ok).catch(function () {});
        } else {
          var t = document.createElement('textarea');
          t.value = code; document.body.appendChild(t); t.select();
          try { document.execCommand('copy'); ok(); } catch (e) {}
          document.body.removeChild(t);
        }
      });
    }
  }

  /* ------------------------------------------------------------------ track */
  var TRACK_STEPS = [
    { key: 'received', ar: 'تم تسجيل الأوردر' },
    { key: 'preparing', ar: 'جاري التجهيز' },
    { key: 'out_for_delivery', ar: 'خرج للتوصيل' },
    { key: 'delivered', ar: 'تم التسليم' }
  ];
  function trackStepIndex(status) {
    var v = String(status || '').toLowerCase();
    for (var i = 0; i < TRACK_STEPS.length; i++) {
      if (v === TRACK_STEPS[i].key || v === TRACK_STEPS[i].ar) return i;
    }
    if (v === 'placed' || v === 'new' || v === 'registered') return 0;
    if (v === 'processing' || v === 'packing') return 1;
    if (v === 'shipped' || v === 'delivering' || v === 'on_the_way') return 2;
    if (v === 'done' || v === 'completed') return 3;
    return 0;
  }
  function initTrack() {
    var form = document.getElementById('trackForm');
    if (!form) return;
    var codeEl = document.getElementById('trackCode');
    var phoneEl = document.getElementById('trackPhone');
    var errEl = document.getElementById('trackErr');
    var resEl = document.getElementById('trackResult');
    var btn = document.getElementById('trackBtn');
    var wantCode = (qs('code') || '').trim().toUpperCase();
    var ready = false;
    try {
      if (wantCode) {
        // arriving from the confirmation screen: fill both fields from the order on this device
        codeEl.value = wantCode;
        var rec = orderRecord(wantCode);
        if (rec && rec.phone) { phoneEl.value = rec.phone; ready = true; }
      }
      var saved = JSON.parse(localStorage.getItem('g_track') || 'null');
      if (!codeEl.value && saved && saved.code) codeEl.value = saved.code;
      if (!phoneEl.value && saved && saved.phone) phoneEl.value = saved.phone;
    } catch (e) { /* ignore */ }

    function showErr(msg) {
      errEl.textContent = msg;
      errEl.hidden = false;
      resEl.hidden = true;
    }
    function normPhone(v) {
      var d = String(v || '').replace(/[^\d]/g, '');
      if (d.indexOf('0020') === 0) d = d.slice(4);
      else if (d.indexOf('20') === 0 && d.length === 12) d = d.slice(2);
      if (d.length === 10 && d.charAt(0) === '1') d = '0' + d;
      return d;
    }
    function paint(order) {
      document.getElementById('tkCode').textContent = order.code || '';
      var when = order.placed_at || order.at || '';
      document.getElementById('tkDate').textContent = when ? fmtStamp(new Date(when)) : '';
      var idx = trackStepIndex(order.status);
      document.getElementById('tkSteps').innerHTML = TRACK_STEPS.map(function (st, i) {
        var cls = i < idx ? 'done' : (i === idx ? 'now' : '');
        var stamp = (i === idx && order.status_at) ? '<span class="ts">' + esc(fmtStamp(new Date(order.status_at))) + '</span>' : '';
        return '<li class="' + cls + '">' + st.ar + stamp + '</li>';
      }).join('');
      var items = order.items || [];
      document.getElementById('tkItems').innerHTML = items.map(function (it) {
        var nm = it.name && (it.name.ar || it.name) || '';
        var bits = [];
        if (it.code) bits.push('<b class="code" dir="ltr">' + esc(String(it.code).toUpperCase()) + '</b>');
        if (it.size) bits.push('مقاس <b class="code" dir="ltr">' + esc(it.size) + '</b>');
        if (it.colour) bits.push(esc(it.colour));
        if (it.qty) bits.push('×' + num(it.qty));
        return '<div class="tk-item"><span class="nm">' + esc(nm) + ' <span class="muted">' + bits.join(' · ') + '</span></span>' +
          (it.price ? '<b>' + money(it.price * (it.qty || 1)) + '</b>' : '') + '</div>';
      }).join('');
      if (order.discount) {
        document.getElementById('tkDiscRow').hidden = false;
        document.getElementById('tkDisc').textContent = '−' + money(order.discount);
      }
      if (order.delivery) {
        document.getElementById('tkShipRow').hidden = false;
        document.getElementById('tkShip').textContent = money(order.delivery);
      }
      document.getElementById('tkTotal').textContent = money(order.total || 0);
      resEl.hidden = false;
      errEl.hidden = true;
      mountPushCard(resEl, order.code || '', normPhone(phoneEl.value));
    }
    function lookup() {
      var code = String(codeEl.value || '').trim().toUpperCase().replace(/\s+/g, '');
      var phone = normPhone(phoneEl.value);
      errEl.hidden = true;
      if (!/^GZ-[A-Z0-9]{4,}$/.test(code)) { showErr('كود الأوردر شكله مش مظبوط — مثال: GZ-AB12CD'); return; }
      if (!/^01[0-9]{9}$/.test(phone)) { showErr('رقم الموبايل لازم يكون ١١ رقم ويبدأ بـ ٠١'); return; }
      var label = btn.textContent;
      btn.disabled = true;
      btn.textContent = 'بنتأكد…';
      function done() { btn.disabled = false; btn.textContent = label; }
      fetchT(CONFIG.trackEndpoint + '?code=' + encodeURIComponent(code) + '&phone=' + encodeURIComponent(phone), 7000)
        .then(function (r) { return r.json().catch(function () { return null; }); })
        .then(function (j) {
          done();
          if (!j || !j.ok || !j.order) {
            var why = j && j.error;
            if (why === 'unavailable' || why === 'not_configured') {
              showErr('تتبّع الأوردر مش متاح دلوقتي. جرّبي بعد شوية أو كلّمينا على واتساب.');
            } else {
              showErr('مفيش أوردر بالكود والرقم دول. راجعي الكود والرقم تاني.');
            }
            return;
          }
          try { localStorage.setItem('g_track', JSON.stringify({ code: code, phone: phone })); } catch (e) { /* ignore */ }
          paint(j.order);
        })
        .catch(function () { done(); showErr('حصلت مشكلة في الاتصال. جرّبي تاني.'); });
    }
    form.addEventListener('submit', function (e) { e.preventDefault(); lookup(); });
    if (ready) setTimeout(lookup, 60);   // straight to the status when the code and phone are already known
  }

  /* ---------------------------------------------------------------- invoice */
  function orderRecord(id) {
    var raw = null;
    try {
      if (id) raw = localStorage.getItem('g_order_' + id);
      if (!raw) raw = sessionStorage.getItem('g_last_order');
    } catch (e) { raw = null; }
    if (!raw) return null;
    try { return JSON.parse(raw); } catch (e) { return null; }
  }
  function fmtStamp(d) {
    try {
      return d.toLocaleDateString('ar-EG', { year: 'numeric', month: 'long', day: 'numeric' }) + ' — ' +
        d.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
    } catch (e) { return d.toISOString().slice(0, 16).replace('T', ' '); }
  }
  function loadScriptOnce(src) {
    return new Promise(function (res, rej) {
      var have = document.querySelector('script[data-src="' + src + '"]');
      if (have) {
        if (have.getAttribute('data-loaded')) return res();
        have.addEventListener('load', function () { res(); });
        have.addEventListener('error', rej);
        return;
      }
      var s = document.createElement('script');
      s.src = src; s.async = true; s.setAttribute('data-src', src);
      s.onload = function () { s.setAttribute('data-loaded', '1'); res(); };
      s.onerror = rej;
      document.head.appendChild(s);
    });
  }
  function saveBlob(blob, name) {
    var u = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = u; a.download = name; a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      if (a.parentNode) a.parentNode.removeChild(a);
      URL.revokeObjectURL(u);
    }, 30000);
  }
  function initInvoice() {
    var id = qs('id') || '';
    var rec = orderRecord(id);
    var paper = document.getElementById('invPaper');
    var actions = document.querySelector('.inv-actions');
    var hint = document.querySelector('.inv-hint');
    if (!rec || (id && rec.id !== id)) {
      if (paper) paper.hidden = true;
      if (actions) actions.hidden = true;
      if (hint) hint.hidden = true;
      var miss = document.getElementById('invMissing');
      if (miss) miss.hidden = false;
      return;
    }
    var when = new Date(rec.at || Date.now());
    var stamp = fmtStamp(when);
    document.getElementById('invNo').textContent = rec.id;
    document.getElementById('invOrder').textContent = rec.id;
    document.getElementById('invDate').textContent = stamp;
    document.getElementById('invIssued').textContent = stamp;
    document.getElementById('invCustName').textContent = rec.name || '—';
    document.getElementById('invCustPhone').textContent = rec.phone || '—';
    document.getElementById('invCustAddr').textContent =
      [rec.address, rec.gov || rec.city].filter(Boolean).join(' — ') || '—';
    var items = rec.items || [];
    document.getElementById('invItems').innerHTML = items.map(function (it) {
      var nm = it.name ? (it.name.ar || it.name.en || '') : '';
      return '<tr>' +
        '<td class="c-code"><b class="code" dir="ltr">' + pcode(it.id) + '</b></td>' +
        '<td class="c-name">' + esc(nm) + '</td>' +
        '<td class="c-size"><b class="code" dir="ltr">' + esc(it.size || '—') + '</b></td>' +
        '<td class="c-col">' + esc(it.colour ? cname(it.colour) : '—') + '</td>' +
        '<td class="c-qty">' + num(it.qty) + '</td>' +
        '<td class="c-price">' + money(it.price * it.qty) + '</td></tr>';
    }).join('');
    var disc = +rec.disc || 0, sub = +rec.sub || 0, del = +rec.del || 0, extra = +rec.extra || 0;
    document.getElementById('invGoods').textContent = money(sub + disc + extra);
    if (disc) document.getElementById('invDisc').textContent = '−' + money(disc);
    else { var dr = document.getElementById('invDiscRow'); if (dr) dr.hidden = true; }
    if (extra) {
      var exLabel = document.getElementById('invExtraRow');
      if (exLabel && rec.coupon) exLabel.querySelector('span').textContent = 'خصم كوبون ' + rec.coupon;
      document.getElementById('invExtra').textContent = '−' + money(extra);
      var er = document.getElementById('invExtraRow'); if (er) er.hidden = false;
    }
    document.getElementById('invShip').textContent = del === 0 ? t('free') : money(del);
    document.getElementById('invTotal').textContent = money(rec.total || (sub + del));

    var btn = document.getElementById('invDownload');
    if (!btn) return;
    var share = document.getElementById('invShare');
    var fname = 'ElGhazaly-Invoice-' + (rec.id || 'order') + '.pdf';
    btn.addEventListener('click', function () {
      if (btn.disabled) return;
      var label = btn.innerHTML;
      btn.disabled = true;
      btn.textContent = lang() === 'ar' ? 'الفاتورة بتتجهز…' : 'Preparing…';
      function reset() { btn.disabled = false; btn.innerHTML = label; }
      loadScriptOnce(url('assets/vendor/html2canvas.min.js'))
        .then(function () { return loadScriptOnce(url('assets/vendor/jspdf.umd.min.js')); })
        .then(function () {
          var scale = Math.min(3, Math.max(2, (window.devicePixelRatio || 1) * 1.6));
          // stretch the sheet to full A4 height so the PDF fills the page: a spacer above the
          // footer takes up whatever room the content leaves
          var prevH = paper.style.height;
          var foot = paper.querySelector('.inv-foot');
          var spacer = document.createElement('div');
          spacer.style.height = '0px';
          if (foot) paper.insertBefore(spacer, foot); else paper.appendChild(spacer);
          var tbl = paper.querySelector('.inv-table');
          var tot = paper.querySelector('.inv-totals');
          var prevTbl = tbl ? tbl.style.marginTop : '';
          var prevTot = tot ? tot.style.marginTop : '';
          paper.style.height = '';
          var contentH = paper.getBoundingClientRect().height;
          var target = Math.max(1123, Math.round(contentH));
          var extra = Math.max(0, target - Math.round(contentH));
          if (tbl) tbl.style.marginTop = Math.round(extra * 0.22) + 'px';
          if (tot) tot.style.marginTop = Math.round(14 + extra * 0.22) + 'px';
          spacer.style.height = Math.round(extra * 0.56) + 'px';
          paper.style.height = target + 'px';
          return window.html2canvas(paper, { scale: scale, backgroundColor: '#ffffff', useCORS: true, logging: false })
            .then(function (c) { tidy(); return c; }, function (e) { tidy(); throw e; });
          function tidy() {
            paper.style.height = prevH;
            if (tbl) tbl.style.marginTop = prevTbl;
            if (tot) tot.style.marginTop = prevTot;
            if (spacer.parentNode) spacer.parentNode.removeChild(spacer);
          }
        })
        .then(function (canvas) {
          var JsPDF = (window.jspdf && window.jspdf.jsPDF) || window.jsPDF;
          var pdf = new JsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
          var pw = 210, ph = 297;
          var iw = pw, ih = canvas.height * pw / canvas.width;
          if (ih > ph) { ih = ph; iw = canvas.width * ph / canvas.height; }
          pdf.addImage(canvas.toDataURL('image/jpeg', 0.94), 'JPEG', (pw - iw) / 2, 0, iw, ih);
          var blob = pdf.output('blob');
          if (share && navigator.canShare) {
            try {
              var file = new File([blob], fname, { type: 'application/pdf' });
              if (navigator.canShare({ files: [file] })) {
                share.hidden = false;
                share.onclick = function (ev) {
                  ev.preventDefault();
                  navigator.share({ files: [file], title: fname }).catch(function () {});
                };
              }
            } catch (e) { /* share stays hidden */ }
          }
          saveBlob(blob, fname);
          reset();
        })
        .catch(function () {
          reset();
          window.print();   // last resort: the browser's own print-to-PDF
        });
    });
  }

  /* ------------------------------------------------------------ order page */
  function initOrder() {
    var box = document.getElementById('orderBox');
    if (!box) return;
    var raw = sessionStorage.getItem('g_last_order');
    var rec = null;
    try { rec = JSON.parse(raw); } catch (e) { rec = null; }
    var id = qs('id') || (rec && rec.id) || '';
    window.GZ_orderRerender = function () {
      if (!rec) return;
      document.getElementById('orderIdVal').textContent = id;
      document.getElementById('orderItems').innerHTML = rec.items.map(function (it) {
        var nm = it.name[lang()] || it.name.ar;
        return '<div class="sum-row"><span>' + esc(nm) + ' × ' + num(it.qty) +
          (it.size ? ' <span class="muted">(' + t('size') + ': <b class="code" dir="ltr">' + esc(it.size) + '</b>' +
            (it.colour ? ' · ' + esc(cname(it.colour)) : '') +
            (it.id ? ' · ' + t('product_code') + ': <b class="code" dir="ltr">' + pcode(it.id) + '</b>' : '') + ')</span>' : '') +
          '</span><b>' + money(it.price * it.qty) + '</b></div>';
      }).join('');
      document.getElementById('orderSub').textContent = money(rec.sub);
      var discEl = document.getElementById('orderDisc');
      if (discEl) { discEl.parentNode.hidden = !rec.disc; discEl.textContent = rec.disc ? '−' + money(rec.disc) : ''; }
      document.getElementById('orderDel').innerHTML = rec.del === 0 ? '<span class="free">' + t('free') + '</span>' : money(rec.del);
      document.getElementById('orderTotal').textContent = money(rec.total);
      document.getElementById('orderName').textContent = rec.name;
      document.getElementById('orderPhone').textContent = rec.phone;
      document.getElementById('orderAddress').textContent = rec.address + ' — ' + (rec.gov || rec.city);
      var invBtn = document.getElementById('orderInvoice');
      if (invBtn) { invBtn.href = url('invoice') + '?id=' + encodeURIComponent(id || rec.id); invBtn.hidden = false; }
      var trkBtn = document.getElementById('orderTrack');
      if (trkBtn) { trkBtn.href = url('track') + '?code=' + encodeURIComponent(id || rec.id); trkBtn.hidden = false; }
      var trkBox = document.getElementById('orderTrackBox');
      if (trkBox) trkBox.hidden = false;
      mountPushCard(box, id || rec.id, rec.phone);
      // WhatsApp secondary button
      var lines = [];
      lines.push(lang() === 'ar' ? 'أوردر جديد من موقع الغزالي' : 'New order from the El-Ghazaly website');
      lines.push((lang() === 'ar' ? 'رقم الأوردر: ' : 'Order: ') + id);
      lines.push((lang() === 'ar' ? 'الاسم: ' : 'Name: ') + rec.name);
      lines.push((lang() === 'ar' ? 'الموبايل: ' : 'Phone: ') + rec.phone);
      lines.push((lang() === 'ar' ? 'العنوان: ' : 'Address: ') + rec.address + ' — ' + rec.city);
      lines.push('');
      rec.items.forEach(function (it, i) {
        lines.push((i + 1) + ') ' + (it.name[lang()] || it.name.ar) + ' × ' + it.qty +
          (it.id ? ' — ' + pcode(it.id) : '') +
          (it.size ? ' — ' + it.size : '') + (it.colour ? ' — ' + cname(it.colour) : '') + ' — ' + money(it.price * it.qty));
      });
      lines.push('');
      lines.push((lang() === 'ar' ? 'المجموع الفرعي: ' : 'Subtotal: ') + money(rec.sub));
      lines.push((lang() === 'ar' ? 'الشحن: ' : 'Delivery: ') + (rec.del === 0 ? t('free') : money(rec.del)));
      lines.push((lang() === 'ar' ? 'الإجمالي: ' : 'Total: ') + money(rec.total));
      lines.push((lang() === 'ar' ? 'الدفع: كاش عند الاستلام' : 'Payment: cash on delivery'));
      var wa = document.getElementById('waBtn');
      if (wa) {
        var num0 = String(CONFIG.whatsapp || '').replace(/[^0-9]/g, '');
        // a placeholder number would send her order to a stranger: no link at all
        if (!num0 || num0 === '201000000000' || num0.length < 10) { wa.parentNode.removeChild(wa); return; }
        wa.href = 'https://wa.me/' + num0 + '?text=' + encodeURIComponent(lines.join('\n'));
      }
    };
    window.GZ_orderRerender();
  }
})();
