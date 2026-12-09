// Abandoned checkout emails: Stripe -> MailerLite.
//
// Stripe calls this function (https://virtualexpert.net/.netlify/functions/stripe-webhook)
// for two events:
//
//   checkout.session.expired    Someone opened a checkout, typed their email,
//                                agreed to hear from us (Stripe's checkbox) and
//                                left without paying. Stripe expires the
//                                checkout after 24 hours and sends this event.
//                                We add them to the MailerLite group
//                                "Abandoned Checkout", which starts the 3-email
//                                reminder sequence, and save which product they
//                                left behind in their subscriber fields.
//
//   checkout.session.completed  Someone paid. We take them out of
//                                "Abandoned Checkout" (the automation is set to
//                                stop for anyone who leaves the group) and add
//                                them to "VirtualExpert Customers".
//
// Setup (Netlify > Site configuration > Environment variables):
//   STRIPE_WEBHOOK_SECRET   the endpoint's signing secret (whsec_...) from
//                           Stripe > Developers > Webhooks > this endpoint
//   MAILERLITE_API_KEY      already set for the form signups
// Without STRIPE_WEBHOOK_SECRET the function does nothing.

var crypto = require('crypto');

var API = 'https://connect.mailerlite.com/api';
var ABANDONED_GROUP = 'Abandoned Checkout';
var CUSTOMER_GROUP = 'VirtualExpert Customers';
var SITE_GROUP = 'VirtualExpert';

// What each Stripe Payment Link sells: name for the emails, where to go back to
// checkout, and the page that explains the product. Keyed by the link's
// metadata.site_key (copied onto every checkout it creates).
var PRODUCTS = {
  kit_inbox:     { name: 'Inbox & Calendar Kit', price: '$49', buy: 'https://buy.stripe.com/aFa5kDenY2gc4Hsg2b87K0d', page: 'https://virtualexpert.net/kits' },
  kit_social:    { name: 'Social Content Kit', price: '$49', buy: 'https://buy.stripe.com/5kQ5kDdjU2gc7TE6rB87K0e', page: 'https://virtualexpert.net/kits' },
  kit_books:     { name: 'Bookkeeping Prep Kit', price: '$49', buy: 'https://buy.stripe.com/eVq14ncfQ3kgfm65nx87K0f', page: 'https://virtualexpert.net/kits' },
  kit_support:   { name: 'Customer Support Kit', price: '$49', buy: 'https://buy.stripe.com/fZufZhcfQ2gcei203d87K0g', page: 'https://virtualexpert.net/kits' },
  kit_website:   { name: 'Client Website Kit', price: '$49', buy: 'https://buy.stripe.com/28EcN50x8dYU1vg03d87K0j', page: 'https://virtualexpert.net/kits' },
  kit_aeo:       { name: 'AEO & SEO Content Kit', price: '$49', buy: 'https://buy.stripe.com/28E8wPgw64okei23fp87K0k', page: 'https://virtualexpert.net/kits' },
  kits_all:      { name: 'All Six Client Kits', price: '$99', buy: 'https://buy.stripe.com/3cIcN53Jk5soei2bLV87K0h', page: 'https://virtualexpert.net/kits' },
  vacourse:      { name: 'AI-Ready VA Course', price: '$297', buy: 'https://buy.stripe.com/eVq9AT1Bc8EAei217h87K04', page: 'https://virtualexpert.net/va-course' },
  vacourse_kits: { name: 'AI-Ready VA Course + all six client kits', price: '$347', buy: 'https://buy.stripe.com/aFa9AT5RsdYUc9U9DN87K0i', page: 'https://virtualexpert.net/va-course' },
  lab:           { name: 'AI VA Lab membership', price: '$29/month', buy: 'https://buy.stripe.com/5kQaEX0x8f2Yb5QeY787K0c', page: 'https://virtualexpert.net/membership' },
  agents:        { name: '20 AI Agents That Pay for Themselves', price: '$49', buy: 'https://buy.stripe.com/4gM00jcfQbQM4Hs17h87K03', page: 'https://virtualexpert.net/agents' },
  bundle:        { name: 'Complete AI Bundle', price: '$59', buy: 'https://buy.stripe.com/eVq5kDgw6aMI1vgdU387K02', page: 'https://virtualexpert.net/guide' },
  guide:         { name: 'AI Client Playbook + Kit', price: '$29', buy: 'https://buy.stripe.com/4gMaEX2Fg084ei2dU387K00', page: 'https://virtualexpert.net/guide' }
};

// Stripe signs every webhook: "t=<time>,v1=<hmac>". Check it so nobody else
// can add people to the list by calling this URL.
function verify(rawBody, header, secret) {
  if (!header) return false;
  var parts = {};
  header.split(',').forEach(function (p) {
    var i = p.indexOf('=');
    var k = p.slice(0, i), v = p.slice(i + 1);
    (parts[k] = parts[k] || []).push(v);
  });
  var t = parts.t && parts.t[0];
  if (!t || !parts.v1) return false;
  if (Math.abs(Date.now() / 1000 - Number(t)) > 600) return false; // 10 minute tolerance
  var expected = crypto.createHmac('sha256', secret).update(t + '.' + rawBody, 'utf8').digest('hex');
  return parts.v1.some(function (sig) {
    return sig.length === expected.length &&
      crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
  });
}

async function ml(path, key, options) {
  var res = await fetch(API + path, Object.assign({
    headers: {
      'Authorization': 'Bearer ' + key,
      'Content-Type': 'application/json',
      'Accept': 'application/json'
    }
  }, options || {}));
  if (res.status === 204) return {};
  var body = await res.json().catch(function () { return {}; });
  if (!res.ok) {
    var err = new Error('MailerLite ' + path + ' ' + res.status + ' ' + JSON.stringify(body));
    err.status = res.status;
    throw err;
  }
  return body;
}

async function groupId(name, key) {
  var found = await ml('/groups?limit=100&filter[name]=' + encodeURIComponent(name), key);
  var match = (found.data || []).find(function (g) { return g.name === name; });
  if (match) return match.id;
  var made = await ml('/groups', key, { method: 'POST', body: JSON.stringify({ name: name }) });
  return made.data.id;
}

function firstName(session) {
  var d = session.customer_details || {};
  var n = d.individual_name || d.name || '';
  return n ? String(n).trim().split(/\s+/)[0] : '';
}

async function onExpired(session, key) {
  var email = ((session.customer_details || {}).email || session.customer_email || '').trim();
  var consent = (session.consent || {}).promotions;
  var product = PRODUCTS[(session.metadata || {}).site_key];
  // Stripe only shares the email when the buyer ticked "keep me updated".
  // Skip anything without an email, with a "no", or not a VirtualExpert product.
  if (!email || consent === 'opt_out' || !product) return 'skipped';

  var fields = {
    abandoned_product: product.name,
    abandoned_price: product.price,
    abandoned_url: product.buy,
    abandoned_page: product.page
  };
  var name = firstName(session);
  if (name) fields.name = name;

  var ids = [await groupId(SITE_GROUP, key), await groupId(ABANDONED_GROUP, key)];
  await ml('/subscribers', key, {
    method: 'POST',
    body: JSON.stringify({ email: email, fields: fields, groups: ids })
  });
  return 'added';
}

async function onCompleted(session, key) {
  var email = ((session.customer_details || {}).email || session.customer_email || '').trim();
  if (!email || !(session.metadata || {}).site_key) return 'skipped';

  var sub = null;
  try { sub = (await ml('/subscribers/' + encodeURIComponent(email), key)).data; }
  catch (e) { if (e.status !== 404) throw e; } // 404: not on the list
  if (!sub) return 'not a subscriber';

  // Stop any reminder sequence for this person.
  var abandoned = await groupId(ABANDONED_GROUP, key);
  var inGroup = (sub.groups || []).some(function (g) { return String(g.id) === String(abandoned); });
  if (inGroup) await ml('/subscribers/' + sub.id + '/groups/' + abandoned, key, { method: 'DELETE' });

  // Remember them as a customer.
  await ml('/subscribers/' + sub.id + '/groups/' + (await groupId(CUSTOMER_GROUP, key)), key, { method: 'POST' });
  return 'customer';
}

exports.handler = async function (event) {
  if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'POST only' };

  var secret = process.env.STRIPE_WEBHOOK_SECRET;
  var key = process.env.MAILERLITE_API_KEY;
  if (!secret || !key) {
    console.log('stripe-webhook: STRIPE_WEBHOOK_SECRET or MAILERLITE_API_KEY not set; ignoring');
    return { statusCode: 200, body: 'not configured' };
  }

  var raw = event.isBase64Encoded ? Buffer.from(event.body || '', 'base64').toString('utf8') : (event.body || '');
  var headers = event.headers || {};
  var sig = headers['stripe-signature'] || headers['Stripe-Signature'];
  if (!verify(raw, sig, secret)) return { statusCode: 400, body: 'bad signature' };

  var evt = JSON.parse(raw);
  var session = (evt.data || {}).object || {};

  try {
    var result = 'ignored';
    if (evt.type === 'checkout.session.expired') result = await onExpired(session, key);
    else if (evt.type === 'checkout.session.completed') result = await onCompleted(session, key);
    console.log('stripe-webhook ' + evt.type + ' ' + session.id + ': ' + result);
    return { statusCode: 200, body: result };
  } catch (err) {
    console.error('stripe-webhook ' + evt.type + ' failed: ' + err.message);
    return { statusCode: 500, body: 'error' }; // Stripe retries
  }
};
