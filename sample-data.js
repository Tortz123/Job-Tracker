// Made-up applications shown the first time the app is opened. Dates are counted back from today.
// Each row: company, role, location, days since applying, later phases as "phase:days after applying", note.
function sampleData() {
  const rows = [
    ['Northwind Labs', 'Software Developer Co-op', 'Vancouver', 3],
    ['Bluefin Robotics', 'Embedded Software Intern', 'Burnaby', 5],
    ['Maple Ledger', 'Full Stack Developer Intern', 'Toronto', 6],
    ['Cedar Health', 'IT Support Co-op', 'Vancouver', 9],
    ['Harbour Analytics', 'Data Engineering Intern', 'Remote', 11],
    ['Summit Games', 'Gameplay Programmer Intern', 'Vancouver', 12, 'T:4'],
    ['Quartz Bank', 'Backend Developer Intern', 'Toronto', 15, 'T:5 S:11', 'Recruiter call went well. They use Java and Postgres.'],
    ['Fernway', 'Frontend Developer Co-op', 'Victoria', 18, 'S:9'],
    ['Lantern Security', 'Cyber Security Analyst Intern', 'Ottawa', 20, 'R:8'],
    ['Pine and Pixel', 'QA Tester Co-op', 'Burnaby', 22, 'S:6 I:14', 'Second interview is a pair programming session.'],
    ['Riverbend Transit', 'Systems Analyst Co-op', 'Surrey', 26],
    ['Atlas Freight', 'DevOps Intern', 'Calgary', 29, 'R:12'],
    ['Copperleaf Energy', 'Software Engineer Intern', 'Vancouver', 33, 'S:7 I:15 O:24', 'Offer deadline is in two weeks.'],
    ['Orchard Learning', 'Web Developer Co-op', 'Remote', 36],
    ['Tidepool Research', 'Machine Learning Intern', 'Montreal', 40, 'R:21'],
    ['Granite Mutual', 'Test Automation Co-op', 'Toronto', 44, 'T:6 R:20'],
    ['Kestrel Air', 'Network Support Technician', 'Richmond', 47],
    ['Moonrise Media', 'Mobile Developer Intern', 'Vancouver', 52, 'R:9'],
    ['Foxglove Bio', 'Data Analyst Co-op', 'Burnaby', 55],
    ['Brightwater City', 'Service Desk Co-op', 'Surrey', 60, 'I:12 R:30'],
    ['Northwind Labs', 'QA Engineer Intern', 'Vancouver', 66, 'R:15'],
    ['Juniper Point', 'Software Developer Intern', 'Ottawa', 71, 'T:3 R:18'],
    ['Ironwood Tools', 'Firmware Engineer Co-op', 'Calgary', 78],
    ['Saffron Eats', 'Backend Engineer Intern', 'Remote', 84, 'R:26'],
    ['Willow Finance', 'Business Analyst Intern', 'Toronto', 96, 'N:60'],
    ['Cedar Health', 'Database Developer Co-op', 'Vancouver', 104],
    ['Starling Telecom', 'Software Engineer Co-op', 'Montreal', 112, 'T:5 S:16 R:35'],
    ['Pebble Cloud', 'Cloud Infrastructure Intern', 'Toronto', 125, 'N:75'],
    ['Harbour Analytics', 'Software Developer Intern', 'Remote', 140],
    ['Aspen Archive', 'Library Systems Assistant', 'Burnaby', 210, 'S:5 I:10 O:16 Y:18', 'Finished this one. Ask Dana for a reference.']
  ];
  const day = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const jobs = {};
  rows.forEach(([co, role, loc, ago, later = '', note = ''], i) => {
    const h = [{ k: 'V', d: day(ago) }, { k: 'A', d: day(ago) }, ...later.split(' ').filter(Boolean).map((x) => { const [k, n] = x.split(':'); return { k, d: day(ago - n) }; })];
    jobs[String(i + 1).padStart(3, '0')] = { co, role, loc, type: 'Internship', pay: '', due: '', url: '', note, h };
  });
  jobs['031'] = { co: 'Drift and Anchor', role: 'Software Developer Co-op', loc: 'Vancouver', type: 'Internship', pay: '', due: '', url: '', note: '', h: [{ k: 'V', d: day(1) }] };
  return { app: 'job-tracker', jobs, settings: {} };
}
