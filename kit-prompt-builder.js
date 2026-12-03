// Prompt Builder for kit buyers (/kit-prompt-builder). Uses the saved client questionnaire
// (kit-profile.js) to fill in ready-to-paste Claude prompts and project setups for every kit.
// Everything runs in the browser. Nothing is sent anywhere.
(function () {
  'use strict';
  var KP = window.KitProfile;
  if (!KP) return;

  var KITS = [
    { id: 'inbox', name: 'Inbox & Calendar' },
    { id: 'support', name: 'Customer Support' },
    { id: 'books', name: 'Bookkeeping Prep' },
    { id: 'social', name: 'Social Content' },
    { id: 'website', name: 'Client Website' },
    { id: 'aeo', name: 'AEO & SEO Content' },
    { id: 'ceo', name: 'CEO reports' }
  ];

  // Shortcuts used inside the templates.
  var P = {};   // client profile
  var F = {};   // task fields
  function p(id, fb) { return KP.val(P, id, fb); }
  function f(id, fb) { var v = (F[id] || '').trim(); return v || '[' + fb + ']'; }
  function who() { return KP.firstName(P); }
  function biz() { return p('business', 'business name'); }
  function ctx() {
    return 'You work for ' + p('name', 'client name') + ', ' + p('role', 'role') + ' at ' + biz() + ', ' + lc(p('what', 'what the business does')) + ' Their customers: ' + lc(p('customers', 'who their customers are')) + ' Time zone: ' + p('location', 'location and time zone') + '.';
  }
  function lc(s) { s = String(s).trim(); if (!s) return s; if (!/[.!?\]]$/.test(s)) s += '.'; return s.charAt(0) === '[' ? s : s.charAt(0).toLowerCase() + s.slice(1); }
  function voice() {
    return 'Write in ' + who() + "'s voice: " + (P.tone || 'Warm and friendly').toLowerCase() + '. ' + p('voice', 'three voice rules') + (P.words ? ' ' + P.words.trim() : '') + ' Sign off "' + p('signoff', 'sign-off') + '".';
  }
  var SAFE = "Never send, post, publish, pay, delete or change anything. Drafts only. If you don't know something, write [NEEDS ANSWER] instead of guessing. If something you need is missing, say exactly what's missing and stop.";
  function never() { return (P.never || '').trim() ? ' Also: ' + P.never.trim() : ''; }
  function ai() { return P.ai === 'ChatGPT' ? 'ChatGPT' : 'Claude'; }

  // Builds the standard "project setup" output.
  function project(name, role, rules, files, connect, schedule, test) {
    var out = [];
    out.push({ title: '1. Create a project', text: 'In ' + ai() + ': Projects → New project → name it:\n\n' + name + ' – ' + biz() });
    out.push({
      title: '2. Paste into the project instructions',
      text: '# ' + name + '\n\n' + role + '\n\n## Your job\n' + rules + '\n\n## Safety\n' + SAFE + never() + '\n\n---\n\n' + KP.profileText(P)
    });
    if (files) out.push({ title: '3. Upload these files to the project', text: files });
    if (connect) out.push({ title: (files ? '4' : '3') + '. Connect', text: connect });
    if (schedule) out.push({ title: 'Scheduled task (' + schedule.when + ')', text: 'In any chat in the project, type the prompt below. ' + ai() + ' will offer to schedule it: approve it, then run it once by hand before you trust the schedule.\n\n---\n\n' + schedule.text });
    if (test) out.push({ title: 'First test', text: test });
    return out;
  }
  function prompt(title, text) { return [{ title: title, text: text }]; }

  var TASKS = [
    // ---------------- Inbox & Calendar ----------------
    { kit: 'inbox', id: 'inbox-triage', name: 'Inbox triage agent', type: 'Project + schedule',
      fields: [
        { id: 'when', label: 'When it runs', def: 'Weekdays at 7:10am' },
        { id: 'faq', label: 'Common questions people email about, with the answers', ph: 'e.g. Do you work outside Austin? Yes, within 50 miles.', rows: 3, opt: true }
      ],
      build: function () {
        return project('Inbox Triage Agent',
          'You manage the inbox for ' + who() + ' at ' + biz() + '. Each morning ' + who() + ' should open one short list, not a full inbox.',
          '- Sort every email into: (1) Needs ' + who() + ' today: clients, deadlines, money, decisions. (2) Can wait: updates, vendors, scheduling. (3) Ignore: newsletters, promotions, notifications.\n- Always flag: ' + p('vip', 'VIP people and topics') + '\n- Draft replies to routine emails. ' + voice() + '\n- Use the FAQ to answer common questions.' + (F.faq ? '\n\n## FAQ\n' + F.faq.trim() : '') + '\n- Never reply about money, contracts, complaints or legal issues. Flag them instead.',
          '- 3 real emails ' + who() + ' wrote (so drafts sound like them)\n- The FAQ or price list, if there is one\n- The VIP list, if it is longer than a few names',
          'Connect ' + p('email', 'email and calendar') + ' so it can read email, create drafts and check real free times.',
          { when: f('when', 'when'), text: 'Scheduled task: Morning inbox sweep, ' + f('when', 'when') + '.\n\n' + ctx() + '\n\nJob: triage ' + who() + "'s inbox and draft routine replies. Read: emails received in the last 24 hours (72 hours on Mondays).\nSteps: (1) Sort into Needs you today, Can wait, Ignore. (2) Flag anything from " + p('vip', 'VIP list') + ' or about money, contracts or deadlines. (3) Create a draft reply for each routine email, signed "' + p('signoff', 'sign-off') + '". Mark anything uncertain [NEEDS ANSWER].\nDeliver: a summary with the Needs you today list first, one line each: who, what, by when.\n' + SAFE },
          'Ask: "Triage my last 20 emails and draft replies to the routine ones." Check the sorting and the voice of 3 drafts. Fix the instructions, then turn on the schedule.');
      } },
    { kit: 'inbox', id: 'meeting-prep', name: 'Meeting prep agent', type: 'Project + schedule',
      fields: [
        { id: 'when', label: 'When it runs', def: 'Weekdays at 6:45am' },
        { id: 'skip', label: 'Meetings to skip', def: 'internal stand-ups, focus blocks, personal events' }
      ],
      build: function () {
        return project('Meeting Prep Agent',
          'You prepare ' + who() + ' for every external meeting so they walk in knowing who, why and what to ask.',
          '- For each meeting today: who is coming (name, company, role), the last 3 emails with them, what was promised last time, the goal of this meeting, and 3 smart questions.\n- Keep each brief under 150 words. Lead with the one thing ' + who() + ' must not forget.\n- Skip: ' + f('skip', 'meetings to skip') + '.\n- Never contact attendees.',
          null,
          'Connect ' + p('email', 'email and calendar') + '. Web search on, so it can look up companies.',
          { when: f('when', 'when'), text: 'Scheduled task: Meeting briefs, ' + f('when', 'when') + '.\n\n' + ctx() + '\n\nJob: write a brief for each external meeting on today\'s calendar (skip ' + f('skip', 'meetings to skip') + ').\nFor each: time, attendees with role and company, the last 3 email threads with them, open promises, the goal of the meeting, and 3 questions to ask. Under 150 words each.\nDeliver: one message with the briefs in time order.\n' + SAFE },
          'Ask: "Write briefs for tomorrow\'s meetings." Check one brief against what you know about that meeting.');
      } },
    { kit: 'inbox', id: 'meeting-notes', name: 'Meeting notes and follow-up', type: 'Prompt',
      fields: [{ id: 'kind', label: 'Kind of meeting', def: 'client call' }],
      build: function () {
        return prompt('Paste this into a chat, then paste the transcript or notes at the end',
          ctx() + '\n\nBelow is the transcript of a ' + f('kind', 'kind of meeting') + '. Write:\n1. A 5-line summary: what the meeting was for and what changed.\n2. Decisions made.\n3. Action items as a table: task, owner, due date. Use "[NO DATE SET]" where no date was agreed. Don\'t invent owners.\n4. Open questions.\n5. A follow-up email from ' + who() + ' to the attendees that recaps the decisions and next steps. ' + voice() + '\n\nOnly use what is in the transcript. ' + SAFE + never() + '\n\nTranscript:\n[paste here]');
      } },
    { kit: 'inbox', id: 'weekly-review', name: 'Weekly review agent', type: 'Project + schedule',
      fields: [{ id: 'when', label: 'When it runs', def: 'Fridays at 3:10pm' }],
      build: function () {
        return project('Weekly Review Agent',
          'Every week you give ' + who() + ' a 2-minute view of the week: what got done, what slipped, and what next week holds.',
          '- Review the week\'s sent email, meetings and any notes in this project.\n- List: wins, promises ' + who() + ' made that are still open, emails waiting more than 3 days for a reply, and next week\'s meetings that need prep.\n- Tie it back to the goals: ' + p('goals', 'top goals') + '\n- End with the 3 most important things for next week.',
          null,
          'Connect ' + p('email', 'email and calendar') + '.',
          { when: f('when', 'when'), text: 'Scheduled task: Weekly review, ' + f('when', 'when') + '.\n\n' + ctx() + '\nGoals: ' + p('goals', 'top goals') + '\n\nJob: review this week\'s email and calendar. Deliver, in this order: (1) Top 3 priorities for next week. (2) Open promises and who they were made to. (3) Emails waiting more than 3 days for a reply. (4) Next week\'s meetings that need prep. (5) Wins worth sharing. Keep it under 300 words.\n' + SAFE },
          'Run it once by hand on a Friday and ask ' + who() + ' which part was most useful.');
      } },

    // ---------------- Customer Support ----------------
    { kit: 'support', id: 'faq-builder', name: 'FAQ builder from past emails', type: 'Prompt',
      fields: [{ id: 'n', label: 'How many past emails you will paste', def: '40' }],
      build: function () {
        return prompt('Paste this into a chat, then paste the emails at the end',
          ctx() + '\n\nBelow are ' + f('n', 'number') + ' real customer emails and the replies that were sent. Build an FAQ:\n1. Group the questions by topic and order the topics by how often they come up.\n2. For each question: the question in the customer\'s words, and the answer taken from the replies that were sent.\n3. If the replies disagree, or no answer was given, write [NEEDS ANSWER from ' + who() + '].\n4. List any questions that suggest a problem with the product, the website or a policy.\n\nUse only what is in the emails. Never invent policies, prices or dates.' + never() + '\n\nEmails:\n[paste here]');
      } },
    { kit: 'support', id: 'support-replies', name: 'Support reply agent', type: 'Project',
      fields: [
        { id: 'policies', label: 'Key policies (refunds, shipping, cancellations, hours)', ph: 'e.g. Refunds within 30 days. Replies within 1 business day.', rows: 3 },
        { id: 'escalate', label: 'Always send to a human', def: 'refund requests, angry customers, anything legal or medical' }
      ],
      build: function () {
        return project('Support Reply Agent',
          'You draft replies to customer questions for ' + biz() + '. A human checks every draft before it is sent.',
          '- Answer from the FAQ and policies only. ' + voice() + '\n- Start with the answer, then the detail. Keep replies under 120 words.\n- Policies:\n' + f('policies', 'refund, shipping, cancellation and response-time policies') + '\n- Always escalate, with a one-line note on why: ' + f('escalate', 'topics to escalate') + '.\n- For every draft, add a confidence line: HIGH (FAQ covers it), MEDIUM (partly) or LOW (needs a human).',
          '- The FAQ (build it with the FAQ builder)\n- The policies page\n- 5 good past replies',
          'Connect the support inbox or help desk if ' + ai() + ' supports it; otherwise paste each question into the chat.',
          null,
          'Paste 5 real past questions and compare the drafts with the replies that were sent.');
      } },
    { kit: 'support', id: 'ticket-sorter', name: 'Daily ticket sort', type: 'Scheduled task',
      fields: [{ id: 'when', label: 'When it runs', def: 'Weekdays at 8:10am' }],
      build: function () {
        return prompt('Scheduled task: Ticket sort, ' + f('when', 'when'),
          ctx() + '\n\nJob: sort yesterday\'s customer messages (72 hours on Mondays).\nSteps: (1) Tag each one: Question, Problem, Order or billing, Feedback, Sales lead, Spam. (2) Mark urgency: Today, This week, Low. Anything about refunds, complaints or ' + p('vip', 'VIP people and topics') + ' is Today. (3) Spot repeats: if 3 or more people ask the same thing, say so.\nDeliver: a table (customer, tag, urgency, one-line summary), sorted by urgency, then the repeats.\n' + SAFE + never());
      } },
    { kit: 'support', id: 'feedback-report', name: 'Monthly feedback themes', type: 'Prompt',
      fields: [{ id: 'month', label: 'Month', def: 'last month' }],
      build: function () {
        return prompt('Paste this into a chat, then paste the month\'s messages, reviews and survey answers',
          ctx() + '\n\nBelow is every customer message, review and survey answer from ' + f('month', 'month') + '. Write a one-page feedback report for ' + who() + ':\n1. The top 5 themes, each with how many times it came up and 2 short real quotes.\n2. What customers love (keep doing it).\n3. What frustrates them, ranked by how often and how much it costs the business.\n4. 3 specific fixes, each with the effort (small, medium, large).\n5. Anything that needs ' + who() + ' this week.\n\nCount, don\'t guess. Quote exactly. Never invent feedback.\n\nMessages:\n[paste here]');
      } },
    { kit: 'support', id: 'welcome-emails', name: 'New customer welcome emails', type: 'Prompt',
      fields: [
        { id: 'product', label: 'What they bought', ph: 'e.g. a full-room design package' },
        { id: 'first', label: 'What new customers should do first', ph: 'e.g. fill in the style quiz, book the measure visit' , rows: 2 }
      ],
      build: function () {
        return prompt('Paste this into a chat',
          ctx() + '\n\nWrite 3 welcome emails for new customers who just bought ' + f('product', 'product or service') + '.\n- Email 1 (right away): thank them, say what happens next and when, and the one thing to do first: ' + f('first', 'first steps') + '.\n- Email 2 (day 3): a helpful tip that makes the purchase work better, and how to get help.\n- Email 3 (day 10): check in, ask one question about how it is going, and invite a reply.\n\nEach email: subject line, preview text, under 150 words. ' + voice() + ' Never promise dates, results or discounts that are not in the profile.' + never());
      } },

    // ---------------- Bookkeeping Prep ----------------
    { kit: 'books', id: 'receipt-chaser', name: 'Receipt and document chaser', type: 'Project + schedule',
      fields: [
        { id: 'when', label: 'When it runs', def: 'Mondays at 9:10am' },
        { id: 'bookkeeper', label: "Bookkeeper's name", ph: 'e.g. Dan at Smith Accounting' }
      ],
      build: function () {
        return project('Receipt Chaser',
          'You make sure ' + who() + "'s bookkeeper, " + f('bookkeeper', 'bookkeeper') + ', has every receipt and document they need each month.',
          '- Compare the transactions list with the receipts folder and list what is missing: date, vendor, amount.\n- Draft short reminder emails to ' + who() + ' (and to vendors, for missing invoices). ' + voice() + '\n- Group missing items by who has to act.\n- Never categorize, approve or pay anything here.',
          '- This month\'s transactions export (CSV)\n- A list of recurring vendors',
          'Connect ' + p('email', 'email') + ' and the drive folder where receipts are saved.',
          { when: f('when', 'when'), text: 'Scheduled task: Missing receipts, ' + f('when', 'when') + '.\n\n' + ctx() + '\n\nJob: find receipts the bookkeeper still needs. Read: the receipts folder and email from the last 30 days for receipts and invoices.\nDeliver: (1) a table of missing receipts (date, vendor, amount, who has it), (2) a draft reminder to ' + who() + ', (3) draft requests to any vendor whose invoice is missing.\nNever share bank or card numbers in a draft. ' + SAFE },
          'Run it on last month and check 5 "missing" items by hand.');
      } },
    { kit: 'books', id: 'expense-categorizer', name: 'Expense categorizer', type: 'Prompt',
      fields: [{ id: 'cats', label: 'Their chart of accounts or category list', ph: 'e.g. Advertising, Software, Contractors, Meals, Travel, Supplies, Bank fees', rows: 3 }],
      build: function () {
        return prompt('Paste this into a chat, then paste the transactions at the end',
          ctx() + '\n\nCategorize the transactions below for the bookkeeper. Use only these categories:\n' + f('cats', 'category list') + '\n\nFor each transaction: date, vendor, amount, category, and confidence (HIGH, MEDIUM, LOW). If it could be personal, or you are not sure, mark it [ASK ' + who().toUpperCase() + '] and say why. Flag duplicates, refunds and anything over $500.\nDeliver a table, then a short list of the questions to ask ' + who() + '.\nYou suggest categories only; the bookkeeper decides. Never give tax advice.\n\nTransactions:\n[paste CSV here]');
      } },
    { kit: 'books', id: 'invoice-reminders', name: 'Invoice reminder agent', type: 'Project + schedule',
      fields: [
        { id: 'terms', label: 'Payment terms', def: 'Net 15' },
        { id: 'when', label: 'When it runs', def: 'Tuesdays at 10:10am' }
      ],
      build: function () {
        return project('Invoice Reminder Agent',
          'You help ' + biz() + ' get paid on time, politely.',
          '- Payment terms: ' + f('terms', 'payment terms') + '.\n- From the unpaid invoices list, draft reminders: friendly at 3 days late, firmer at 14 days, and flag ' + who() + ' at 30 days (no draft).\n- Each reminder: invoice number, amount, due date, how to pay. ' + voice() + '\n- Never threaten, add fees or mention collections unless ' + who() + ' writes the words.',
          '- The current unpaid invoices list (export from ' + p('tools', 'invoicing tool') + ')\n- How clients can pay',
          'Connect ' + p('email', 'email') + ' so it can create drafts.',
          { when: f('when', 'when'), text: 'Scheduled task: Invoice reminders, ' + f('when', 'when') + '.\n\n' + ctx() + '\n\nJob: check unpaid invoices and draft reminders. Terms: ' + f('terms', 'payment terms') + '.\nSteps: (1) List every overdue invoice: client, number, amount, days late. (2) Draft a friendly reminder for 3-13 days late, a firmer one for 14-29 days. (3) Flag 30+ days for ' + who() + ' with no draft.\nDeliver: the list with the total overdue, then the drafts.\n' + SAFE },
          'Run it once and read every draft before any are sent.');
      } },
    { kit: 'books', id: 'month-end', name: 'Month-end summary', type: 'Prompt',
      fields: [{ id: 'month', label: 'Month', def: 'last month' }],
      build: function () {
        return prompt('Paste this into a chat, then paste the month\'s numbers',
          ctx() + '\n\nWrite a plain-English month-end summary for ' + who() + ' for ' + f('month', 'month') + ', from the numbers below (profit and loss, cash balance, unpaid invoices, bills due).\n1. Three lines: money in, money out, what is left.\n2. What changed from last month and why, if the numbers show it.\n3. Unpaid invoices and bills due in the next 30 days.\n4. 3 questions to ask the bookkeeper.\n5. One thing to watch next month.\n\nUse only these numbers. Show your math. Never give tax or legal advice.\n\nNumbers:\n[paste here]');
      } },

    // ---------------- Social Content ----------------
    { kit: 'social', id: 'brand-voice', name: 'Brand voice guide', type: 'Prompt',
      fields: [],
      build: function () {
        return prompt('Paste this into a chat, then paste 10 of their best posts or emails',
          ctx() + '\n\nWhat they told me about their voice: ' + (P.tone || 'Warm and friendly').toLowerCase() + '. ' + p('voice', 'voice rules') + (P.words ? ' ' + P.words.trim() : '') + '\n\nFrom the samples below, write a one-page brand voice guide:\n1. Voice in 3 words, with what each means and does not mean.\n2. 10 do\'s and 10 don\'ts, each with an example.\n3. Words and phrases they use; words to avoid.\n4. How they open and close posts.\n5. One example post rewritten badly, then in their voice.\n\nSave the result as brand-voice.md and upload it to every content project.\n\nSamples:\n[paste here]');
      } },
    { kit: 'social', id: 'content-plan', name: 'Monthly content plan', type: 'Prompt',
      fields: [
        { id: 'platforms', label: 'Platforms', def: 'Instagram and LinkedIn' },
        { id: 'per', label: 'Posts per week', def: '3' },
        { id: 'month', label: 'Month', ph: 'e.g. January 2027' },
        { id: 'dates', label: 'Launches, events or dates to plan around', ph: 'e.g. New service launch Jan 15, closed Jan 1', rows: 2, opt: true }
      ],
      build: function () {
        return prompt('Paste this into the content project',
          ctx() + '\nWhat they sell: ' + p('offers', 'offers') + '\nGoals: ' + p('goals', 'goals') + '\n\nPlan ' + f('month', 'month') + ' for ' + f('platforms', 'platforms') + ', ' + f('per', 'posts per week') + ' posts a week.' + (F.dates ? ' Plan around: ' + F.dates.trim() + '.' : '') + '\nMix: 40% helpful tips, 25% behind the scenes, 20% proof and stories (only real ones I give you), 15% offers.\nDeliver a table: date, platform, post type, topic, hook (first line), call to action. Then 3 ideas for a longer piece I can turn into a week of posts.\nNever invent client stories, results or reviews; write [REAL STORY NEEDED] where one would fit.' + never());
      } },
    { kit: 'social', id: 'repurpose', name: 'One piece into a week of posts', type: 'Prompt',
      fields: [{ id: 'platforms', label: 'Platforms', def: 'Instagram, LinkedIn and Facebook' }],
      build: function () {
        return prompt('Paste this into the content project, then paste the piece at the end',
          ctx() + '\n\nTurn the piece below (a blog post, video transcript, newsletter or talk) into a week of posts for ' + f('platforms', 'platforms') + ':\n- 5 posts, each with a different angle: a tip, a myth, a story, a list, a question.\n- For each: the platform, a hook under 12 words, the post, a call to action, and an image idea.\n- 1 short-video script, under 45 seconds.\n' + voice() + '\nUse only facts in the piece. Keep each post right for its platform\'s length.\n\nPiece:\n[paste here]');
      } },
    { kit: 'social', id: 'comment-replies', name: 'Comment and review replies', type: 'Prompt',
      fields: [],
      build: function () {
        return prompt('Paste this into the content project, then paste the comments or reviews',
          ctx() + '\n\nDraft a reply to each comment or review below.\n- Thank people by first name, answer the question, and keep it under 40 words.\n- For complaints or bad reviews: acknowledge, don\'t argue, and invite them to ' + p('email', 'contact email') + '. Flag these for ' + who() + ' to approve.\n- Skip spam; list it separately.\n' + voice() + ' ' + SAFE + never() + '\n\nComments:\n[paste here]');
      } },
    { kit: 'social', id: 'content-report', name: 'Monthly content report', type: 'Prompt',
      fields: [{ id: 'month', label: 'Month', def: 'last month' }],
      build: function () {
        return prompt('Paste this into a chat, then paste the platform stats',
          ctx() + '\nGoals: ' + p('goals', 'goals') + '\n\nWrite a one-page content report for ' + who() + ' for ' + f('month', 'month') + ' from the stats below.\n1. Three headline numbers and how they compare with last month.\n2. The top 3 posts and why they worked.\n3. What didn\'t work.\n4. What we will do differently next month (3 changes).\n5. Leads, sales or bookings that came from social, if the numbers show it.\nPlain English, no jargon. Use only these numbers.\n\nStats:\n[paste here]');
      } },

    // ---------------- Client Website ----------------
    { kit: 'website', id: 'site-brief', name: 'Website brief', type: 'Prompt',
      fields: [
        { id: 'pages', label: 'Pages', def: 'Home, Services, About, Contact' },
        { id: 'action', label: 'The one thing visitors should do', ph: 'e.g. book a free consult' },
        { id: 'style', label: 'Look and feel', ph: 'e.g. warm, light, lots of photos, like a design magazine', rows: 2 }
      ],
      build: function () {
        return prompt('Paste this into a chat to write the site brief',
          ctx() + '\nWhat they sell: ' + p('offers', 'offers') + '\n\nWrite a website brief I can hand to Claude Code to build the site.\n- Pages: ' + f('pages', 'pages') + '\n- Main action for visitors: ' + f('action', 'main action') + '\n- Look and feel: ' + f('style', 'style') + '\nFor each page: its goal, the sections in order, the headline and the copy for each section, and the call to action. ' + voice() + '\nAdd: a color palette (3-5 hex colors), 2 Google Font pairings, a title and meta description for each page, and a list of the photos needed.\nNever invent testimonials, awards, numbers or client names; write [REAL TESTIMONIAL NEEDED] where one would go.' + never());
      } },
    { kit: 'website', id: 'site-build', name: 'Build the site with Claude Code', type: 'Prompt',
      fields: [{ id: 'domain', label: 'Domain', ph: 'e.g. studiom.com' }],
      build: function () {
        return prompt('Paste this into Claude Code with the brief attached',
          'Build a fast, accessible static website for ' + biz() + ' (' + f('domain', 'domain') + ') from the attached brief.\n\nRules:\n- Plain HTML, CSS and a little JavaScript. No framework and no build step, so Netlify can publish the folder as it is.\n- One shared styles.css. Mobile first; check it at 375px and 1280px.\n- Every page: a unique title and meta description, one H1, alt text on every image, and Open Graph tags.\n- A contact form that works on Netlify (data-netlify="true") with a thank-you page.\n- Add sitemap.xml, robots.txt, a 404 page and a favicon.\n- LocalBusiness schema (JSON-LD) on the home page with only the facts in the brief.\n- Use placeholder images from the brief\'s photo list until real photos arrive.\n- Don\'t invent testimonials, numbers or awards.\n\nWhen done, list every page, anything that still needs real content, and how to deploy it to Netlify.');
      } },
    { kit: 'website', id: 'site-edit', name: 'Client edit request', type: 'Prompt',
      fields: [{ id: 'change', label: 'What the client asked for', ph: 'e.g. Add the new spring package to Services and change the phone number', rows: 3 }],
      build: function () {
        return prompt('Paste this into Claude Code in the site\'s repository',
          'Make this change to the ' + biz() + ' website:\n' + f('change', 'requested change') + '\n\nRules: match the existing style and layout. Change only what is needed. ' + voice() + ' Keep titles, meta descriptions and schema up to date if the content changes. Don\'t invent facts.\nWhen done, show me what changed on each page in plain English so I can send it to ' + who() + ' for approval, and open a pull request so I can review the preview link before it goes live.');
      } },

    // ---------------- AEO & SEO ----------------
    { kit: 'aeo', id: 'question-finder', name: 'Find the questions to answer', type: 'Prompt',
      fields: [{ id: 'service', label: 'Service or topic', ph: 'e.g. kitchen remodel design' }],
      build: function () {
        return prompt('Paste this into a chat with web search on',
          ctx() + '\n\nFind 30 questions real ' + lc(p('customers', 'customers')).replace(/\.$/, '') + ' ask about ' + f('service', 'service or topic') + ' before they buy.\n- Use what people actually type into Google and ask AI assistants: "how much", "how long", "is it worth", "what\'s the difference", "how do I choose".\n- Group them: cost, process, choosing, problems, comparisons.\n- For each: the question in the customer\'s words, how close it is to a buying decision (high, medium, low), and which service page it should link to.\n- Mark the 10 best ones to write first: high buying intent and something ' + who() + ' can answer from experience.\nDon\'t invent search volumes.');
      } },
    { kit: 'aeo', id: 'aeo-article', name: 'AEO article (brief, draft, edit)', type: '3 prompts',
      fields: [
        { id: 'q', label: 'The question the article answers', ph: 'e.g. How much does it cost to redesign a kitchen in Austin?' },
        { id: 'notes', label: "The client's expertise and opinions on it", ph: 'Paste notes from a 10-minute voice memo or call', rows: 3 },
        { id: 'page', label: 'Related service page URL', ph: 'e.g. studiom.com/services/kitchens' },
        { id: 'len', label: 'Length', def: '900 to 1,400 words' }
      ],
      build: function () {
        var reader = lc(p('customers', 'reader')).replace(/\.$/, '');
        return [
          { title: 'Prompt 1: the brief', text: 'We\'re writing an article for ' + biz() + ' that answers: "' + f('q', 'question') + '". Reader: ' + reader + '. ' + who() + '\'s expertise and opinions: ' + f('notes', 'notes from the client') + ' Related service page: ' + f('page', 'URL') + '.\n\nWrite a brief: (1) a short direct answer in 2 to 4 sentences; (2) 4 to 7 follow-up questions to use as headings, in the reader\'s words; (3) for each heading, the key points and any fact that needs a source; (4) one example from the client\'s notes; (5) 4 to 6 FAQ questions not covered by the headings; (6) a title under 60 characters and a meta description under 155 characters; (7) a list of every fact I need to check, with where to check it.' },
          { title: 'Prompt 2: the draft (same chat)', text: 'Write the article from this brief. Open with the short answer in a box labeled "Short answer." Then a two-sentence intro. Use each follow-up question as an H2 and answer it in the first sentence under it, then explain. Use numbered steps for processes and a table for comparisons. Plain, warm, direct language for ' + reader + '; short paragraphs; no filler. Don\'t invent statistics, studies, quotes or client stories: where a fact is needed and not in the brief, write [SOURCE NEEDED]. End with the FAQ section, then one sentence pointing to ' + f('page', 'service page') + ' as the next step. Length: ' + f('len', 'length') + '.' },
          { title: 'Prompt 3: the voice edit (same chat)', text: 'Edit this article so it sounds like ' + who() + ': ' + (P.tone || 'warm and friendly').toLowerCase() + '. ' + p('voice', 'voice rules') + (P.words ? ' ' + P.words.trim() : '') + ' Cut any sentence that doesn\'t help the reader act or decide. Make sure the first sentence under every heading answers that heading on its own, so it would make sense if quoted alone. Keep all facts as they are and keep every [SOURCE NEEDED] marker. Show me the edited article, then a list of what you changed.' },
          { title: 'Then', text: 'Fill every [SOURCE NEEDED] yourself from the source the brief named, or ask ' + who() + '. If you can\'t verify a fact, cut it. Then use "Schema and metadata" for the code.' }
        ];
      } },
    { kit: 'aeo', id: 'schema', name: 'Schema and metadata', type: 'Prompt',
      fields: [{ id: 'url', label: 'Article URL', ph: 'e.g. studiom.com/blog/kitchen-redesign-cost' }],
      build: function () {
        return prompt('Paste this into a chat, then paste the finished article',
          'For the article below, published at ' + f('url', 'article URL') + ' by ' + biz() + ' (author: ' + p('name', 'author') + ', ' + p('role', 'role') + '):\n1. A title tag under 60 characters and a meta description under 155 characters.\n2. JSON-LD with Article (headline, author, publisher, datePublished [today], dateModified) and FAQPage using the FAQ questions and answers exactly as written.\n3. 3 to 5 internal links to suggest: anchor text and which existing page.\n4. A URL slug.\nOutput the JSON-LD in one <script type="application/ld+json"> block ready to paste. Use only facts in the article.\n\nArticle:\n[paste here]');
      } },
    { kit: 'aeo', id: 'ai-check', name: 'Check how AI assistants answer', type: 'Prompt',
      fields: [{ id: 'qs', label: 'Questions to test', ph: 'e.g. best kitchen designer in Austin; how much does a kitchen redesign cost in Austin', rows: 3 }],
      build: function () {
        return prompt('Run monthly, in a chat with web search on',
          'I track how AI assistants answer questions for ' + biz() + (P.website ? ' (' + P.website.trim() + ')' : '') + ', ' + lc(p('what', 'what the business does')) + '\n\nFor each question below, search the web and answer it as you would for a real user. Then tell me: (1) which businesses and pages you would mention or cite; (2) whether ' + biz() + ' appears, and where; (3) what the cited pages have that ours doesn\'t (a direct answer, a price range, local detail, FAQ, reviews); (4) one specific change to our site that would make us more likely to be cited.\nGive me a table at the end: question, are we cited (yes/no), who is, the fix.\n\nQuestions:\n' + f('qs', 'questions'));
      } },

    // ---------------- CEO reports ----------------
    { kit: 'ceo', id: 'ceo-weekly', name: 'CEO weekly report agent', type: 'Project + schedule',
      fields: [
        { id: 'sheet', label: 'Where the numbers live', def: 'the "CEO Dashboard" Google Sheet' },
        { id: 'metrics', label: 'The numbers that matter', def: 'revenue, new leads, sales calls booked, cash in the bank, unpaid invoices', rows: 2 },
        { id: 'when', label: 'When it runs', def: 'Mondays at 7:10am' }
      ],
      build: function () {
        return project('CEO Weekly Report',
          'Every week you give ' + who() + ' a one-page report on the business: the numbers, what they mean, and what to do about them.',
          '- Read the numbers from ' + f('sheet', 'the dashboard sheet') + ': ' + f('metrics', 'metrics') + '.\n- Compare each number with last week and with its target. Mark each: On track, Watch, Off track.\n- Explain what changed in plain English, in one line each. Show your math.\n- Pull in context from email and calendar: big deals, problems, meetings this week.\n- Tie everything to the goals: ' + p('goals', 'top goals') + '\n- End with 3 decisions or actions for ' + who() + ' this week.\n- Never invent a number. If one is missing, say which and leave it blank.',
          '- The dashboard sheet (or connect Google Drive)\n- The targets for each number\n- Last month\'s report, if there is one',
          'Connect Google Drive (to read the sheet) and ' + p('email', 'email and calendar') + '.',
          { when: f('when', 'when'), text: 'Scheduled task: CEO weekly report, ' + f('when', 'when') + '.\n\n' + ctx() + '\nGoals: ' + p('goals', 'top goals') + '\n\nJob: write ' + who() + '\'s weekly business report. Read: ' + f('sheet', 'the dashboard sheet') + ' (the latest week and the week before), plus last week\'s email and this week\'s calendar.\nDeliver: (1) a 3-line summary; (2) a table: metric, this week, last week, target, status (On track, Watch, Off track) for ' + f('metrics', 'metrics') + '; (3) what changed and why, one line each; (4) this week\'s key meetings and deadlines; (5) 3 actions for ' + who() + '. Under 400 words.\nNever invent numbers; if one is missing, say so. ' + SAFE },
          'Fill in two weeks of numbers, run it by hand, and check every number in the table against the sheet. Build the sheet with the CEO Dashboard Builder.');
      } },
    { kit: 'ceo', id: 'monday-priorities', name: 'Monday priorities', type: 'Prompt',
      fields: [],
      build: function () {
        return prompt('Paste this into a chat with email and calendar connected',
          ctx() + '\nGoals: ' + p('goals', 'top goals') + '\n\nLook at ' + who() + '\'s calendar for this week, emails from the last 7 days that still need a reply, and any open promises. Then give ' + who() + ':\n1. The 3 most important things to get done this week, and why each matters to the goals.\n2. Meetings that need prep, and what to prepare.\n3. What to say no to or hand off to their VA.\n4. One thing that will make next week easier.\nUnder 250 words. ' + SAFE);
      } },
    { kit: 'ceo', id: 'investor-update', name: 'Monthly owner or investor update', type: 'Prompt',
      fields: [{ id: 'aud', label: 'Who it is for', def: 'the team' }],
      build: function () {
        return prompt('Paste this into a chat, then paste the month\'s numbers and notes',
          ctx() + '\n\nWrite ' + who() + '\'s monthly update for ' + f('aud', 'audience') + ' from the numbers and notes below.\nSections: Highlights (3 bullets), The numbers (a table with last month and the change), What went well, What didn\'t and what we\'re doing about it, Focus for next month, Where we need help.\n' + voice() + ' Use only the numbers given and never round in a way that changes the story. Under 450 words.\n\nNumbers and notes:\n[paste here]');
      } }
  ];

  // ---------------- UI ----------------
  // Free mode (the public /client-prompt-builder page): the questionnaire and FREE tasks work for
  // everyone; the rest are shown locked with a link to the kits. Buyers use /kit-prompt-builder.
  var FREE_MODE = document.body.getAttribute('data-kit-mode') === 'free';
  var FREE = ['meeting-notes', 'brand-voice', 'monday-priorities'];
  function locked(t) { return FREE_MODE && FREE.indexOf(t.id) === -1; }
  var kitSel = document.getElementById('pb-kit');
  var taskSel = document.getElementById('pb-task');
  var fieldsEl = document.getElementById('pb-fields');
  var outEl = document.getElementById('pb-output');
  var typeEl = document.getElementById('pb-type');
  var profEl = document.getElementById('pb-profile');
  if (!kitSel || !taskSel) return;

  var saved = {};
  try { saved = JSON.parse(localStorage.getItem('ve_kit_pb_fields_v1')) || {}; } catch (e) {}
  function saveFields() { try { localStorage.setItem('ve_kit_pb_fields_v1', JSON.stringify(saved)); } catch (e) {} }

  kitSel.innerHTML = '<option value="">All kits</option>' + KITS.map(function (k) { return '<option value="' + k.id + '">' + KP.esc(k.name) + '</option>'; }).join('');
  var params = new URLSearchParams(location.search);
  if (params.get('kit')) kitSel.value = params.get('kit');

  function fillTasks() {
    var k = kitSel.value;
    var html = '';
    KITS.forEach(function (kit) {
      if (k && kit.id !== k) return;
      html += '<optgroup label="' + KP.esc(kit.name) + '">';
      TASKS.forEach(function (t) { if (t.kit === kit.id) html += '<option value="' + t.id + '">' + KP.esc(t.name) + (locked(t) ? ' (kit buyers)' : FREE_MODE ? ' (free)' : '') + '</option>'; });
      html += '</optgroup>';
    });
    var prev = taskSel.value;
    taskSel.innerHTML = html;
    if (prev && taskSel.querySelector('option[value="' + prev + '"]')) taskSel.value = prev;
  }
  function task() { return TASKS.filter(function (t) { return t.id === taskSel.value; })[0] || TASKS[0]; }

  function renderFields() {
    var t = task();
    if (locked(t)) { fieldsEl.innerHTML = ''; return; }
    var vals = saved[t.id] || {};
    fieldsEl.innerHTML = t.fields.map(function (fd) {
      var v = vals[fd.id] != null ? vals[fd.id] : (fd.def || '');
      var input = fd.rows
        ? '<textarea data-pb="' + fd.id + '" rows="' + fd.rows + '" placeholder="' + KP.esc(fd.ph || '') + '">' + KP.esc(v) + '</textarea>'
        : '<input type="text" data-pb="' + fd.id + '" autocomplete="off" placeholder="' + KP.esc(fd.ph || '') + '" value="' + KP.esc(v) + '">';
      return '<label class="ft-field">' + KP.esc(fd.label) + (fd.opt ? ' <small>Optional</small>' : '') + input + '</label>';
    }).join('') || '<p class="ft-hint" style="margin:0">Nothing else to fill in: this one runs on the questionnaire answers.</p>';
    fieldsEl.querySelectorAll('[data-pb]').forEach(function (el) {
      el.addEventListener('input', function () {
        saved[t.id] = saved[t.id] || {};
        saved[t.id][el.getAttribute('data-pb')] = el.value;
        saveFields();
        render();
      });
    });
  }

  var current = [];
  function render() {
    var t = task();
    P = KP.current();
    F = {};
    fieldsEl.querySelectorAll('[data-pb]').forEach(function (el) { F[el.getAttribute('data-pb')] = el.value; });
    if (profEl) profEl.textContent = KP.profileText(P);
    typeEl.textContent = t.type;
    var kitName = KITS.filter(function (k) { return k.id === t.kit; })[0].name;
    if (locked(t)) {
      current = [];
      outEl.innerHTML = '<div class="pb-lock"><p class="ft-label">Included with every client kit</p><h3>' + KP.esc(t.name) + '</h3>' +
        '<p>This ' + KP.esc(t.type.toLowerCase()) + ' fills itself in from your questionnaire, ready to paste into Claude. It comes with the full Prompt Builder: ' + TASKS.length + ' prompts and project setups for all six kits, plus the CEO Dashboard Builder.</p>' +
        '<a class="btn btn-primary" href="/kits' + (t.kit !== 'ceo' ? '#kits' : '') + '">See the client kits, from $49</a>' +
        '<p class="ft-note">Already bought a kit? Use the link on your download page.</p></div>';
      setActions(false);
      return;
    }
    setActions(true);
    current = t.build();
    outEl.innerHTML = current.map(function (s, i) {
      return '<div class="pb-sec"><div class="pb-sec-head"><h3>' + KP.esc(s.title) + '</h3><button type="button" class="btn btn-light btn-sm" data-copy="' + i + '">Copy</button></div><pre class="ft-prompt">' + KP.esc(s.text) + '</pre></div>';
    }).join('');
    outEl.querySelectorAll('[data-copy]').forEach(function (b) {
      b.addEventListener('click', function () { KP.copy(current[+b.getAttribute('data-copy')].text, b); });
    });
  }
  function setActions(on) {
    ['pb-copy-all', 'pb-download'].forEach(function (id) { var b = document.getElementById(id); if (b) b.disabled = !on; });
  }

  function asMarkdown() {
    var t = task();
    return '# ' + t.name + ' – ' + biz() + '\n\n' + current.map(function (s) { return '## ' + s.title + '\n\n' + s.text; }).join('\n\n') + '\n';
  }

  kitSel.addEventListener('change', function () { fillTasks(); renderFields(); render(); });
  taskSel.addEventListener('change', function () { renderFields(); render(); });
  document.getElementById('pb-copy-all').addEventListener('click', function () { KP.copy(asMarkdown(), this); });
  document.getElementById('pb-download').addEventListener('click', function () {
    KP.download(KP.slug(P.business) + '-' + task().id + '.md', asMarkdown());
  });
  var pc = document.getElementById('pb-profile-copy');
  if (pc) pc.addEventListener('click', function () { KP.copy(KP.profileText(KP.current()), pc); });
  var pd = document.getElementById('pb-profile-download');
  if (pd) pd.addEventListener('click', function () { KP.download('business-profile.md', KP.profileText(KP.current())); });

  // Free mode: the business profile download is behind a short email form (Netlify form
  // "business-profile", which main.js and the MailerLite function treat as an email signup).
  var gate = document.getElementById('pb-gate');
  var UNLOCK = 've_kit_profile_unlocked_v1';
  function unlocked() { try { return !FREE_MODE || localStorage.getItem(UNLOCK) === '1'; } catch (e) { return !FREE_MODE; } }
  function showGate() {
    var open = unlocked();
    if (gate) gate.hidden = open;
    var box = document.getElementById('pb-profile-box');
    if (box) box.hidden = !open;
  }
  if (gate) {
    var form = gate.querySelector('form');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var btn = form.querySelector('button[type="submit"]'), err = gate.querySelector('[data-error]');
      if (err) err.hidden = true;
      if (btn) btn.disabled = true;
      var bizField = form.querySelector('[name="business"]');
      if (bizField) bizField.value = (KP.current().business || '').slice(0, 120);
      fetch('/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(new FormData(form)).toString() })
        .then(function (res) {
          if (!res.ok) throw new Error(res.status);
          try { localStorage.setItem(UNLOCK, '1'); } catch (e2) {}
          if (typeof window.trackForm === 'function') window.trackForm('business-profile');
          showGate();
          // Copy, download and the unlocked state make the profile usable on any page load.
          document.getElementById('pb-profile-box').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        })
        .catch(function () { if (err) err.hidden = false; })
        .then(function () { if (btn) btn.disabled = false; });
    });
  }
  showGate();

  KP.mount(document.getElementById('kp-root'));
  KP.onChange(render);
  fillTasks();
  if (FREE_MODE && !params.get('task')) taskSel.value = 'meeting-notes';
  if (params.get('task') && taskSel.querySelector('option[value="' + params.get('task') + '"]')) taskSel.value = params.get('task');
  renderFields();
  render();
})();
