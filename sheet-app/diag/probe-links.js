// Can the job-board pages be followed to the employer's own application form?
const urls = (process.env.LINKS || [
  'https://himalayas.app/companies/mindy-support/jobs/51167-data-annotator?utm_source=api',
  'https://himalayas.app/companies/20four7va/jobs/cpt-11837-executive-operations-virtual-assistant?utm_source=api',
  'https://himalayas.app/companies/international-youth-federation/jobs/senior-executive-assistant?utm_source=api',
  'https://himalayas.app/companies/virtual-flux-integrated-service-limited/jobs/product-operations-associate?utm_source=api',
  'https://weworkremotely.com/remote-jobs/twilio-executive-assistant-3',
  'https://jobspresso.co/job/customer-support-representative-zen-educate/',
].join('\n')).split('\n');
const ATS = /https?:\\?\/\\?\/[^"'\s<>]*(greenhouse\.io|lever\.co|ashbyhq\.com|workable\.com|smartrecruiters\.com|recruitee\.com|bamboohr\.com|breezy\.hr|myworkdayjobs\.com|jobvite\.com|teamtailor\.com|personio\.|rippling\.com|applytojob\.com|forms\.gle|typeform\.com|docs\.google\.com\/forms)[^"'\s<>]*/gi;
(async () => {
  for (const u of urls) {
    try {
      const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Google-Apps-Script)' } });
      const b = await r.text();
      const links = [...new Set((b.match(ATS) || []).map(x => x.replace(/\\\//g, '/')))].slice(0, 5);
      const apply = (b.match(/"applicationLink"\s*:\s*"([^"]+)"|href="([^"]+)"[^>]*>\s*Apply/gi) || []).slice(0, 4);
      console.log(`${r.status} ${b.length}B ${u}\n   cloudflare: ${/Just a moment/.test(b)}; ATS links: ${links.join(' , ') || '-'}; apply: ${apply.join(' , ').slice(0, 400) || '-'}`);
    } catch (e) { console.log('ERR ' + u + ' ' + e.message); }
  }
})();
