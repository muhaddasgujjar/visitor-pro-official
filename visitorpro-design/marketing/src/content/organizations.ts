/** The nine organization types, each with its default playbook. */
export const organizations = [
  {
    label: 'Office',
    color: '#2456E8',
    tagline: 'Meetings, interviews, couriers and contractors, with host approval and NDAs.',
    scenarios: [ 'Interview candidate', 'Client meeting', 'Courier drop-off', 'IT or vendor contractor', 'Board or VIP guest', 'Event company vehicle' ],
    rules: [
      { label: 'Visiting hours', value: '9 AM to 6 PM' },
      { label: 'Host approval', value: 'Required' },
      { label: 'NDA', value: 'Accepted at check-in' }
    ],
    icon: 'M4 21V5a1 1 0 011-1h9a1 1 0 011 1v16M15 9h4a1 1 0 011 1v11M3 21h18M8 8h3M8 12h3M8 16h3'
  },
  {
    label: 'Hotel',
    color: '#9A3412',
    tagline: 'Loaded vehicles at the back gate, equipment passes, banquet vendors and guest visitors.',
    scenarios: [ 'Supplier delivery', 'Banquet or event vendor', 'Laundry collection', 'Guest visitor', 'Maintenance contractor' ],
    rules: [ { label: 'Loading bay hours', value: '6 AM to 11 AM' }, { label: 'Equipment pass', value: 'On every vehicle' } ],
    icon: 'M3 19V6M3 15h18v4M21 15v-2.5A3.5 3.5 0 0017.5 9H11v6M7 12.5a1.8 1.8 0 100-3.6 1.8 1.8 0 000 3.6z'
  },
  {
    label: 'Hospital',
    color: '#0E7490',
    tagline: 'Visiting hours, wards and bed numbers, ICU approval and infection control.',
    scenarios: [
      'Patient visit',
      'ICU or isolation visit',
      'Outpatient appointment',
      'Medical representative',
      'Supply or ambulance vehicle',
      'Event company vehicle'
    ],
    rules: [
      { label: 'Visiting hours', value: '11 AM to 1 PM and 5 PM to 7 PM' },
      { label: 'Visitors per patient', value: '2 at a time' },
      { label: 'ICU and isolation', value: 'Doctor approval first' },
      { label: 'Children under 12', value: 'Not allowed in wards' }
    ],
    icon: 'M5 3h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2zM12 8v8M8 12h8'
  },
  {
    label: 'School',
    color: '#7C3AED',
    tagline: 'Safe pickup with an authorised guardian list and pickup codes.',
    scenarios: [ 'Student pickup', 'Early dismissal', 'Parent meeting', 'Admission enquiry', 'Vendor or delivery', 'Event company vehicle' ],
    rules: [
      { label: 'Visitors allowed', value: '8 AM to 2 PM' },
      { label: 'Pickup', value: 'Authorised guardians only' },
      { label: 'Pickup code', value: 'Checked at the gate' }
    ],
    icon: 'M2 5.5C4.5 4.2 8 4.2 12 6c4-1.8 7.5-1.8 10-.5V19c-2.5-1.3-6-1.3-10 .5-4-1.8-7.5-1.8-10-.5zM12 6v13.5'
  },
  {
    label: 'University',
    color: '#0F4C81',
    tagline: 'Campus gates with student and staff cards, guest passes, hostel visits and lab deliveries.',
    scenarios: [ 'Admission visitor', 'Hostel visit', 'Faculty meeting', 'Seminar or event guest', 'Alumni visit', 'Lab or event equipment vehicle' ],
    rules: [
      { label: 'Campus hours', value: '7 AM to 8 PM' },
      { label: 'Guests', value: 'CNIC and a host department' },
      { label: 'Hostel visitors', value: 'Warden approval, until 6 PM' }
    ],
    icon: 'M2 9l10-5 10 5-10 5zM6 11.5V16c0 1.5 2.7 3 6 3s6-1.5 6-3v-4.5M22 9v6'
  },
  {
    label: 'Factory',
    color: '#B45309',
    tagline: 'Safety induction, PPE checks, permits to work and material passes.',
    scenarios: [ 'Contractor with induction', 'Raw material delivery', 'Auditor or inspector', 'Hot work visitor', 'Event company vehicle' ],
    rules: [
      { label: 'PPE', value: 'Helmet, vest and safety shoes' },
      { label: 'Induction', value: 'Confirmed before entry' },
      { label: 'Hot work', value: 'Permit number required' }
    ],
    icon: 'M3 21V10l6 4V10l6 4V6h3a1 1 0 011 1v14zM3 21h18M8 17h1M12 17h1M16 17h1'
  },
  {
    label: 'Warehouse',
    color: '#047857',
    tagline: 'Dock slots, truck seals, driver details and load counts in and out.',
    scenarios: [ 'Inbound truck', 'Outbound pickup', 'Auditor or inspector', 'Contractor', 'Event company vehicle' ],
    rules: [ { label: 'Dock slot', value: 'Availability checked' }, { label: 'Truck seal', value: 'Recorded in and out' } ],
    icon: 'M3 9l9-5 9 5v12H3zM7 21v-8h10v8M7 17h10'
  },
  {
    label: 'Residential',
    color: '#BE185D',
    tagline: 'Resident approval for guests, deliveries and monthly passes for domestic staff.',
    scenarios: [ 'Guest visit', 'Delivery rider', 'Domestic help', 'Moving truck', 'Event company vehicle' ],
    rules: [ { label: 'Guests', value: 'Resident approves each one' }, { label: 'Domestic help', value: 'Monthly passes' } ],
    icon: 'M3 11l9-7 9 7M5 10v11h14V10M10 21v-6h4v6'
  },
  {
    label: 'Events',
    color: '#C2410C',
    tagline: 'Ticket and guest list checks, VIP zones, crew access and vendor load-in.',
    scenarios: [ 'Ticket holder', 'VIP guest', 'Crew or artist', 'Vendor load-in' ],
    rules: [
      { label: 'Capacity', value: 'Shown live at the door' },
      { label: 'VIP lounge', value: 'Wristband needed' },
      { label: 'Crew and vendors', value: 'Separate gate' }
    ],
    icon: 'M3 8a2 2 0 012-2h14a2 2 0 012 2v2a2 2 0 000 4v2a2 2 0 01-2 2H5a2 2 0 01-2-2v-2a2 2 0 000-4zM14 6v12'
  }
];
