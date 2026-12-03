// Tries candidate job sources that can filter for worldwide / Nigeria / Africa jobs, and reports what each returns.
const urls = [
  'https://himalayas.app/jobs/api/search?q=assistant&worldwide=true',
  'https://himalayas.app/jobs/api/search?country=NG',
  'https://himalayas.app/jobs/api/search?country=Nigeria',
  'https://himalayas.app/jobs/api/search?q=customer%20support&country=NG&sort=recent',
  'https://himalayas.app/jobs/api?limit=20&offset=0',
  'https://jobicy.com/api/v2/remote-jobs?count=50&geo=anywhere',
  'https://jobicy.com/api/v2/remote-jobs?count=50&geo=emea',
  'https://jobicy.com/api/v2/remote-jobs?count=50&geo=africa',
  'https://jobicy.com/api/v2/remote-jobs?count=50&geo=nigeria',
  'https://jobs.workable.com/api/v1/jobs?location=Nigeria&workplace=remote',
  'https://jobs.workable.com/api/v1/jobs?query=assistant&location=Nigeria&workplace=remote',
  'https://jobs.workable.com/api/v1/jobs?query=customer%20support&location=Nigeria',
  'https://jobs.workable.com/api/v1/jobs?query=assistant&workplace=remote&location=Africa',
  'https://remotive.com/api/remote-jobs?limit=3000',
  'https://remotive.com/api/remote-jobs?search=assistant',
  'https://www.workingnomads.com/api/exposed_jobs/',
  'https://remoteok.com/api',
  'https://weworkremotely.com/categories/remote-customer-support-jobs.rss',
  'https://weworkremotely.com/remote-jobs.rss',
  'https://www.themuse.com/api/public/jobs?location=Flexible%20%2F%20Remote&page=1',
  'https://www.arbeitnow.com/api/job-board-api',
  'https://remote.co/remote-jobs/feed/',
  'https://jobspresso.co/?feed=job_feed',
  'https://www.myjobmag.com/feed',
  'https://www.myjobmag.com/jobs-by-field/remote/feed',
  'https://ngcareers.com/feed',
  'https://www.hotnigerianjobs.com/feed/',
  'https://nodesk.co/remote-jobs/index.xml',
  'https://4dayweek.io/rss',
  'https://www.workingnomads.com/jobsrss',
  'https://remoteafrica.io/feed',
  'https://www.jobgether.com/remote-jobs/nigeria',
  'https://himalayas.app/jobs/countries/nigeria',
  'https://remotive.com/remote-jobs?locations=Nigeria',
  'https://api.lever.co/v0/postings/mercor?mode=json',
  'https://boards-api.greenhouse.io/v1/boards/outlier/jobs',
  'https://boards-api.greenhouse.io/v1/boards/scaleai/jobs',
  'https://api.ashbyhq.com/posting-api/job-board/alignerr',
  'https://api.ashbyhq.com/posting-api/job-board/mercor',
  'https://api.ashbyhq.com/posting-api/job-board/micro1',
  'https://jobs.ashbyhq.com/api/non-user-graphql',
  'https://www.dynamitejobs.com/remote-jobs',
  'https://remote.com/jobs/all',
  'https://www.getonbrd.com/api/v0/search/jobs?query=assistant&remote=true',
];
(async () => {
  for (const u of urls) {
    const t = Date.now();
    try {
      const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 25000);
      const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Google-Apps-Script)', Accept: 'application/json, text/xml, */*' }, signal: ctl.signal });
      const body = await r.text(); clearTimeout(timer);
      let info = '';
      try {
        const j = JSON.parse(body);
        const arr = Array.isArray(j) ? j : (j.jobs || j.data || j.results || j.items || Object.values(j).find(Array.isArray) || []);
        const locs = {};
        arr.forEach(x => { if (!x || typeof x !== 'object') return;
          const k = Object.keys(x).filter(k => /location|region|geo|country|restriction/i.test(k));
          const v = k.map(k2 => JSON.stringify(x[k2])).join(' ').slice(0, 60); locs[v] = (locs[v] || 0) + 1; });
        info = `JSON items ${arr.length}; keys ${arr[0] ? Object.keys(arr[0]).slice(0, 25).join(',') : '-'}; locations: ` +
          Object.entries(locs).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, n]) => `${k} ×${n}`).join(' | ');
        if (j.total || j.totalCount || j.count) info += `; total ${j.total || j.totalCount || j.count}`;
      } catch (e) {
        const items = (body.match(/<item[\s>]/g) || []).length + (body.match(/<entry[\s>]/g) || []).length;
        const regions = {}; (body.match(/<region>([^<]*)<\/region>/g) || []).forEach(x => { regions[x] = (regions[x] || 0) + 1; });
        info = `text ${body.length} B; feed items ${items}; ${Object.entries(regions).slice(0, 8).map(([k, n]) => k + ' ×' + n).join(' ')}; nigeria mentions ${(body.match(/nigeria/gi) || []).length}; worldwide/anywhere ${(body.match(/worldwide|anywhere/gi) || []).length}; ` +
          `start: ${body.replace(/\s+/g, ' ').slice(0, 160)}`;
      }
      console.log(`${r.status} ${Date.now() - t}ms ${u}\n    ${info.slice(0, 900)}`);
    } catch (e) { console.log(`ERR ${Date.now() - t}ms ${u}: ${e.message}`); }
  }
})();
