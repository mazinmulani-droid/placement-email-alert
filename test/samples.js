// Sample emails for the local test. Company names are made up.
// Add your own real examples here (from / subject / body) when tuning the rules.
module.exports = [
  // ---------------- should ALERT
  {
    name: 'Placement cell: new drive with registration deadline',
    expect: ['alert'],
    fields: { company: 'Acme Semiconductors', role: 'Analog Design Engineer', deadline: '28th December 2026', category: 'New Opening' },
    email: {
      from: 'Training & Placement Cell <placement@example-institute.ac.in>',
      subject: 'Acme Semiconductors - Campus Recruitment Drive for 2027 Batch (ECE/EEE)',
      body: 'Dear Students,\n\nAcme Semiconductors is visiting our campus for the 2027 batch.\n\nCompany Name: Acme Semiconductors Pvt. Ltd.\nJob Role: Analog Design Engineer\nEligibility Criteria: CGPA 7.0 and above\nCTC: 14 LPA\nJob Location: Bengaluru\n\nRegister on the Google Form.\nLast date to register: 28th December 2026, 11:59 PM\n\nRegards,\nT&P Cell'
    }
  },
  {
    name: 'TPO: shortlist for interview',
    expect: ['alert'],
    fields: { company: 'NovaTech Systems', category: 'Shortlist', eventDate: '30 Dec 2026 at 10:00 AM' },
    email: {
      from: 'TPO Office <tpo@example-institute.ac.in>',
      subject: 'Shortlisted students for NovaTech Systems interview',
      body: 'Dear all,\nPlease find attached the list of shortlisted students for the technical interview of NovaTech Systems on 30 Dec 2026 at 10:00 AM.\nVenue: Seminar Hall 2\nReporting time: 9:30 AM, formal dress code.\n'
    }
  },
  {
    name: 'Online test schedule (from coordinator, unknown address)',
    expect: ['alert'],
    fields: { company: 'Zenith Microsystems', category: 'Test', eventDate: 'January' },
    email: {
      from: 'Rahul (Placement Coordinator) <rahul.ece21@example-institute.ac.in>',
      subject: 'Online Assessment schedule - Zenith Microsystems',
      body: 'Hi everyone,\nThe online test for Zenith Microsystems (Hardware Engineer role) will be held on HackerRank.\nDate: 3rd January 2027, 2:00 PM\nTest link will be shared on registered email IDs. Only students who registered on Superset are eligible.\n'
    }
  },
  {
    name: 'Superset job posting notification',
    expect: ['alert'],
    fields: { company: 'Orbit Networks' },
    email: {
      from: 'Superset <no-reply@joinsuperset.com>',
      subject: 'New Job Posted: Orbit Networks - Graduate Engineer Trainee',
      body: 'A new job has been posted by your placement cell.\nCompany: Orbit Networks\nProfile: Graduate Engineer Trainee\nApply before 31 Dec 2026, 5 PM.\n'
    }
  },
  {
    name: 'Test email sent from personal Gmail (README sample)',
    expect: ['alert'],
    fields: { company: 'Test Company', role: 'Embedded Systems Intern', deadline: '31st December 2026', category: 'Registration' },
    email: {
      from: 'Me <someone@gmail.com>',
      subject: 'Test Company - On-Campus Placement Drive 2027 Batch | Registration Deadline',
      body: 'Dear Students,\n\nTest Company is conducting an on-campus recruitment drive for the 2027 batch (ECE, EEE, CSE).\n\nCompany Name: Test Company\nJob Role: Embedded Systems Intern + PPO\nCTC: 12 LPA\nLast date to register: 31st December 2026, 11:59 PM\n\nRegister via the Google Form. Online test on 5th January 2027.\n\nRegards,\nTraining & Placement Cell'
    }
  },
  {
    name: 'Pre-placement talk reminder',
    expect: ['alert'],
    fields: { company: 'Helix Robotics', category: 'Pre-Placement Talk' },
    email: {
      from: 'Career Development Cell <cdc@example-institute.ac.in>',
      subject: 'Reminder: Pre-Placement Talk by Helix Robotics today at 4 PM',
      body: 'All registered students must attend the PPT. Venue: Main Auditorium.'
    }
  },

  // ---------------- should NOT alert
  {
    name: 'Coaching ad pretending to be about placements',
    expect: ['ignore', 'maybe'],
    email: {
      from: 'PrepMaster <offers@prepmaster.example.com>',
      subject: 'Crack your campus placements! Bootcamp at 50% off - Enroll now',
      body: 'Limited seats. Join our masterclass and get 100% placement assistance. Unsubscribe here.'
    }
  },
  {
    name: 'LinkedIn job alert (blocked domain)',
    expect: ['blocked'],
    email: {
      from: 'LinkedIn Job Alerts <jobalerts-noreply@linkedin.com>',
      subject: '30+ new jobs for Electronics Engineer - hiring now',
      body: 'Job opening: Hardware Engineer. Apply now. CTC competitive.'
    }
  },
  {
    name: 'Institute mess / hostel notice',
    expect: ['ignore'],
    email: {
      from: 'Hostel Office <hostel@example-institute.ac.in>',
      subject: 'Mess menu for next week',
      body: 'Please find the revised mess menu attached. Feedback form will close on Friday.'
    }
  },
  {
    name: 'Department newsletter',
    expect: ['ignore', 'maybe'],
    email: {
      from: 'IEEE Student Branch <ieee@example-institute.ac.in>',
      subject: 'IEEE Newsletter - December edition',
      body: 'Highlights: hackathon winners, upcoming webinar on VLSI, quiz results. View in browser. Unsubscribe.'
    }
  },
  {
    name: 'Fest promotion',
    expect: ['ignore'],
    email: {
      from: 'Cultural Committee <culturals@example-institute.ac.in>',
      subject: 'Register now for TechFest 2027 - win prizes!',
      body: 'Registration open for all events. Last date to register: 10 Jan. Win prizes worth 1 lakh.'
    }
  },
  {
    name: 'Random spam',
    expect: ['ignore'],
    email: {
      from: 'Deals <deals@shop.example.com>',
      subject: 'Year end SALE - flat 70% off',
      body: 'Use coupon NEWYEAR for extra cashback.'
    }
  }
];
