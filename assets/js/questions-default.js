// The built-in question list. Once you save changes in the dashboard's
// Questions editor, the saved version is used instead of this one.
//
// Question types:
//   short     one-line answer (format: 'text' | 'email' | 'tel' | 'url')
//   long      paragraph answer
//   choice    pick one option
//   words     pick several words from a list (min / max), with "add your own"
//   sliders   one or more "left ↔ right" sliders
//   colours   up to N colour circles (colour picker or hex code)
//   lettering pick lettering styles from visual examples
//   upload    file uploads (images or PDFs)
//   links     a list of web links (e.g. Pinterest boards)
// showIf: { question: 'brand_type', equals: 'refresh' } shows a question only for matching answers.

window.SENICA_DEFAULT_QUESTIONS = {
  version: 1,
  sections: [
    {
      id: 'about', title: 'About you', minutes: 3,
      intro: 'The basics, so I know who I’m talking to.',
      questions: [
        { id: 'contact_name', type: 'short', label: 'Your name', required: true },
        { id: 'contact_email', type: 'short', format: 'email', label: 'Email address', required: true },
        { id: 'contact_phone', type: 'short', format: 'tel', label: 'Phone number' },
        { id: 'contact_role', type: 'short', label: 'Your role in the business' },
        { id: 'business_name', type: 'short', label: 'Business name', required: true },
        { id: 'business_website', type: 'short', format: 'url', label: 'Website', help: 'If you have one.' },
        { id: 'business_socials', type: 'short', label: 'Social media handles', placeholder: 'e.g. @littlefernflorals' },
        { id: 'business_location', type: 'short', label: 'Where are you based?' },
        { id: 'business_age', type: 'short', label: 'How long have you been in business?' },
        { id: 'brand_type', type: 'choice', label: 'Is this a brand-new business or brand, or a refresh of an existing one?', required: true,
          options: [ { value: 'new', label: 'A brand-new business or brand' }, { value: 'refresh', label: 'A refresh of an existing brand' } ] },
        { id: 'timeline', type: 'long', label: 'When would you ideally like to launch? Are there any fixed deadlines?', help: 'Events, openings, product launches — anything with a date attached.' }
      ]
    },
    {
      id: 'business', title: 'The business', minutes: 2,
      intro: 'What you do and how it works.',
      questions: [
        { id: 'business_what', type: 'long', label: 'Tell me what your business does.' },
        { id: 'offerings', type: 'long', label: 'List your main products or services. Which ones matter most to your business?' },
        { id: 'team_model', type: 'long', label: 'How big is your team, and how do you make money?', help: 'e.g. online store, services, subscriptions, wholesale.' }
      ]
    },
    {
      id: 'story', title: 'Story & purpose', minutes: 3,
      intro: 'Where you came from and why you do it.',
      questions: [
        { id: 'origin', type: 'long', label: 'How did your business start? Tell me the story behind it.' },
        { id: 'mission', type: 'long', label: 'What’s your mission (why you exist) and your vision (where you’re heading)?' },
        { id: 'values', type: 'words', label: 'Pick 3–5 values that matter most to your business.', min: 3, max: 5, allowCustom: true,
          options: ['Honesty','Quality','Creativity','Sustainability','Community','Innovation','Craftsmanship','Inclusivity','Simplicity','Fun','Trust','Courage','Care','Excellence','Authenticity','Generosity'] }
      ]
    },
    {
      id: 'audience', title: 'Audience', minutes: 2,
      intro: 'The people you want to reach.',
      questions: [
        { id: 'customer_who', type: 'long', label: 'Who is your ideal customer?', help: 'Age, location, job — whatever helps paint the picture.' },
        { id: 'customer_cares', type: 'long', label: 'What does your ideal customer care about?', help: 'Lifestyle, attitudes, what they value.' },
        { id: 'problem', type: 'long', label: 'What problem do you solve for your customers?' }
      ]
    },
    {
      id: 'different', title: 'What makes you different', minutes: 2,
      intro: 'Why people choose you.',
      questions: [
        { id: 'difference', type: 'long', label: 'What makes you different? Why do customers choose you over others?' },
        { id: 'price', type: 'sliders', label: 'Where do you sit on price?', pairs: [ ['Budget-friendly', 'Premium'] ] }
      ]
    },
    {
      id: 'personality', title: 'Brand personality', minutes: 3,
      intro: 'How your brand should feel.',
      questions: [
        { id: 'personality_words', type: 'words', label: 'Pick 3–5 words that describe how you want your brand to feel.', min: 3, max: 5, allowCustom: true,
          options: ['Warm','Bold','Calm','Playful','Refined','Earthy','Confident','Friendly','Luxurious','Quirky','Honest','Energetic','Elegant','Grounded','Rebellious','Nurturing','Clever','Relaxed','Polished','Adventurous'] },
        { id: 'personality_sliders', type: 'sliders', label: 'Where does your brand sit between each pair?',
          pairs: [ ['Classic','Modern'], ['Playful','Serious'], ['Minimal','Expressive'], ['Approachable','Exclusive'], ['Quiet','Bold'], ['Traditional','Innovative'] ] }
      ]
    },
    {
      id: 'tone', title: 'Tone of voice', minutes: 3,
      intro: 'How your brand sounds when it speaks.',
      questions: [
        { id: 'tone_sliders', type: 'sliders', label: 'How do you want your brand to sound?',
          pairs: [ ['Formal','Casual'], ['Serious','Funny'], ['Reserved','Enthusiastic'] ] },
        { id: 'tone_notes', type: 'long', label: 'Anything else about how you want to sound?' },
        { id: 'admired_voices', type: 'long', label: 'Name any brands whose voice or writing style you admire, and tell me why.' },
        { id: 'existing_copy', type: 'long', label: 'Do you have any existing taglines, slogans or copy? Paste it here.' },
        { id: 'existing_copy_files', type: 'upload', label: 'Or upload it', help: 'Images or PDFs, up to 20 MB each.' }
      ]
    },
    {
      id: 'inspiration', title: 'Inspiration', minutes: 2,
      intro: 'Anything that captures the feeling you’re after.',
      questions: [
        { id: 'pinterest', type: 'links', label: 'Link your Pinterest boards or any inspiration pages.', placeholder: 'https://pinterest.com/…' },
        { id: 'inspiration_files', type: 'upload', label: 'Upload images or files you love.', help: 'Images or PDFs, up to 20 MB each.' },
        { id: 'inspiration_notes', type: 'long', label: 'What do you love about them?' }
      ]
    },
    {
      id: 'visual', title: 'Visual direction', minutes: 4,
      intro: 'Colours, lettering and style.',
      questions: [
        { id: 'current_brand_files', type: 'upload', label: 'Upload your current logo and any brand guidelines.', showIf: { question: 'brand_type', equals: 'refresh' } },
        { id: 'current_keep', type: 'long', label: 'What would you like to keep from your current brand, and what should go?', showIf: { question: 'brand_type', equals: 'refresh' } },
        { id: 'colours', type: 'colours', label: 'Choose up to three colours you love for your brand.', count: 3,
          help: 'Click a circle to open the colour picker, or paste a hex code if you already have brand colours. Leave any you’re unsure about empty.' },
        { id: 'colours_notes', type: 'long', label: 'Any colours you’d like to avoid, or anything else about colour?' },
        { id: 'lettering', type: 'lettering', label: 'Which lettering styles feel right?',
          options: ['Serif','Sans-serif','Script','Display','Handwritten','Not sure'] },
        { id: 'dislikes', type: 'long', label: 'Any styles you really dislike? Any cultural considerations I should know about?', help: 'e.g. te reo Māori, meaningful symbols.' }
      ]
    },
    {
      id: 'systems', title: 'Systems & processes', minutes: 3,
      intro: 'How things run behind the scenes.',
      questions: [
        { id: 'tools', type: 'words', label: 'Which tools do you use day to day?', allowCustom: true,
          options: ['Shopify','Squarespace','Wix','WordPress','Canva','Google Workspace','Microsoft 365','Xero','MYOB','Square','Stripe','Mailchimp','Klaviyo','Notion','Trello','Asana','Instagram','Facebook','Later / Planoly'] },
        { id: 'systems_sliders', type: 'sliders', label: 'How do things run today?',
          pairs: [ ['Ad hoc','Systemised'], ['Mostly me','Shared across a team'], ['In my head','Written down'] ] },
        { id: 'systems_struggles', type: 'long', label: 'What feels messy, slow or stressful in how the business runs right now?', help: 'e.g. enquiries getting lost, chasing invoices, rewriting the same emails.' },
        { id: 'systems_help', type: 'words', label: 'Which of these would you like help setting up?', allowCustom: true,
          options: ['Enquiries & quoting','Client onboarding','Bookings & scheduling','Invoicing & payments','Email marketing','Social media planning','Brand templates (Canva)','Online shop','Customer follow-up','File & photo organisation','Team how-to guides'] },
        { id: 'systems_time', type: 'long', label: 'Which tasks take more time than they should?' },
        { id: 'brand_files', type: 'choice', label: 'Where do your brand files live?',
          options: [ { value: 'one_place', label: 'All in one place' }, { value: 'scattered', label: 'Scattered across devices and inboxes' }, { value: 'someone_else', label: 'Someone else has them' }, { value: 'not_sure', label: 'Not sure' } ] },
        { id: 'systems_stop', type: 'long', label: 'Anything you’d like to stop using or move away from?' }
      ]
    },
    {
      id: 'wrapup', title: 'Wrap-up', minutes: 1,
      intro: 'Almost done.',
      questions: [
        { id: 'anything_else', type: 'long', label: 'Is there anything else I should know?' },
        { id: 'contact_pref', type: 'choice', label: 'What’s the best way to reach you?',
          options: [ { value: 'email', label: 'Email' }, { value: 'phone', label: 'Phone call' }, { value: 'text', label: 'Text message' }, { value: 'whatsapp', label: 'WhatsApp' } ] }
      ]
    }
  ]
};
