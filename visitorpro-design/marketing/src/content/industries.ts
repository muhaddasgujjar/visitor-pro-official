import type { Guide } from '~/content/guides';
import { HUB } from '~/content/guides';

/**
 * One page per kind of place. The visit types, details asked and checks are the product's own starting
 * playbooks (mobile/src/features/playbooks/data.ts); administrators can edit them.
 */
const head = ['Visit', 'Asked at registration', 'Checked before entry'];
const EDIT = 'These are the starting settings. An administrator can change the visit types, questions, checks and house rules in the web console.';

export const industries: Guide[] = [
  {
    path: `${HUB}/offices`,
    name: 'Offices',
    title: 'Visitor Management for Offices and Reception | VisitorPro',
    description: 'Run office reception without a paper book: interviews, client meetings, couriers and contractors, host approval, NDA consent and a front desk screen.',
    h1: 'Visitor management for offices',
    answer: 'VisitorPro helps an office reception invite guests, notify hosts, take consent and see who is in the building. Interview candidates, clients, couriers and contractors each get their own short checklist, so the front desk treats every visit the same way whoever is on duty.',
    blocks: [
      {
        h2: 'Office visits it is ready for',
        table: {
          caption: 'Starting visit types for offices',
          head,
          rows: [
            ['Interview candidate', 'Position applied for', 'CV and ID seen, NDA signed, HR confirmed the slot, escort assigned'],
            ['Client meeting', 'Meeting room, host', 'Host confirmed, guest Wi-Fi code given, pass worn'],
            ['Courier drop-off', 'Courier company, recipient', 'Parcel logged, recipient told, courier stays in the lobby'],
            ['IT or vendor contractor', 'Company, work area', 'ID checked, NDA signed, laptop and tool serials recorded, escort assigned'],
            ['Board or VIP guest', 'Meeting room, number of guests', 'Host approved the list, parking reserved, reception told'],
          ],
        },
        text: [EDIT],
      },
      {
        h2: 'Hosts decide, reception does not chase',
        text: [
          'When somebody arrives without an invitation, reception sends the host a request. The host approves or declines on their phone, and a decline needs a reason. Reception sees the answer on screen.',
          'For planned days, staff can invite guests one at a time or up to 200 at once from a spreadsheet file, for example for a training day or a round of interviews.',
        ],
      },
      {
        h2: 'A front desk screen for busy mornings',
        text: ['The console has a front desk page with large names, who is arriving and who is ready to leave. Surnames can be hidden when visitors can see the screen. The same page checks a visitor in by the one-time code from their pass.'],
      },
      {
        h2: 'Consent you can find again',
        text: ['If your office requires it, visitors accept your privacy notice and NDA at check-in, and the time is stored with that visit. The text is yours: VisitorPro records the acceptance and does not provide legal documents.'],
      },
    ],
    faqs: [
      { q: 'Can reception work without the mobile app?', a: 'Yes. Reception can register, invite, check in and check out in the web console. The app is for guards and for people who move around.' },
      { q: 'Do employees use it for attendance?', a: 'No. VisitorPro is for visitors, vehicles and equipment. It is not a staff attendance system.' },
    ],
    related: ['/qr-gate-pass', '/mobile-visitor-management', `${HUB}/universities`],
  },
  {
    path: `${HUB}/schools`,
    name: 'Schools',
    title: 'School Visitor Management: Pickup, Parents, Vendors | VisitorPro',
    description: 'Visitor management for schools: guided checks for student pickup and early dismissal, parent meetings, vendors kept to the service gate, and roll call.',
    h1: 'Visitor management for schools',
    answer: 'VisitorPro gives a school gate a clear routine for everyone who is not a student or staff member. A guard picks the kind of visit, such as student pickup or a parent meeting, and has to complete the checks for it before the visitor can be registered.',
    blocks: [
      {
        h2: 'Student pickup, step by step',
        steps: [
          ['Name the student', 'The guard enters the student’s name and class and how the adult is related.'],
          ['Compare with your list', 'The guard confirms that the adult is on the school’s authorised guardian list and that the photo ID matches it.'],
          ['Match the pickup code', 'The guard confirms the code your school has given to the family.'],
          ['Tell the teacher', 'The class teacher is informed, and only then can the visit be registered.'],
        ],
        text: ['The guardian list and the pickup codes stay with your school. VisitorPro makes sure that the guard confirms each check, and records the visit.'],
      },
      {
        h2: 'Other visits at a school gate',
        table: {
          caption: 'Starting visit types for schools',
          head,
          rows: [
            ['Early dismissal', 'Student and class, reason', 'Parent approved by phone, principal’s slip received, guardian ID checked'],
            ['Parent meeting', 'Teacher, class', 'Appointment found, escort to the class, pass worn'],
            ['Admission enquiry', 'Child’s age or grade, contact number', 'Directed to the front office, pass worn'],
            ['Vendor or delivery', 'Company, delivering to', 'Service gate used, away from classrooms, escort assigned'],
            ['Event company vehicle', 'Company, number plate', 'Booking approved, setup time agreed, escort assigned'],
          ],
        },
        text: [EDIT],
      },
      {
        h2: 'Keep someone out, quietly',
        text: ['An administrator can put a person on the school’s watchlist with a reason. If a visit matches the list, the guard is warned before a pass is issued. Letting that person in anyway needs a written note, which goes to the audit log. The list is visible only inside your school’s own account.'],
      },
      {
        h2: 'Visitors in an evacuation',
        text: ['Class registers cover the students. A VisitorPro roll call covers the parents, vendors and contractors who are checked in at that moment, and works from the last saved list if the network is down.'],
      },
    ],
    faqs: [
      { q: 'Does VisitorPro track students?', a: 'No. It records visitors. A student’s name and class appear only as a detail of a pickup or a similar visit.' },
      { q: 'Can parents be invited before a meeting?', a: 'Yes. Staff can pre-register parents one by one or from a spreadsheet file, and each receives a QR pass for their time.' },
    ],
    related: [`${HUB}/universities`, '/qr-gate-pass', '/mobile-visitor-management'],
  },
  {
    path: `${HUB}/universities`,
    name: 'Universities',
    title: 'University and Campus Visitor Management | VisitorPro',
    description: 'Visitor management for a campus with several gates: admissions, hostel visits, faculty meetings, seminar guests and lab deliveries, each with its own checks.',
    h1: 'Visitor management for universities',
    answer: 'VisitorPro lets a university manage visitors at several campus gates in one account. Each gate has its own passes and guards, while administrators see every gate together. Admissions, hostels, faculties and event organisers can each invite their own guests.',
    blocks: [
      {
        h2: 'Several gates, one picture',
        text: [
          'Each pass is for one gate. If a guest scans at a different one, the guard sees “wrong site” and can direct them, so a pass for the admissions office is not used at the hostel gate.',
          'Guards are assigned to a gate. Administrators see who is on campus across all of them.',
        ],
      },
      {
        h2: 'Campus visits it is ready for',
        table: {
          caption: 'Starting visit types for universities',
          head,
          rows: [
            ['Admission visitor', 'Applicant, programme', 'ID checked, directed to the admissions office, pass worn'],
            ['Hostel visit', 'Student and hostel, relation', 'Warden approved, inside visiting hours, ID checked, hostel register updated'],
            ['Faculty meeting', 'Department, faculty member', 'Department confirmed, directions or escort given'],
            ['Seminar or event guest', 'Event, organiser', 'Name on the guest list, ID checked'],
            ['Alumni visit', 'Graduation year, visiting', 'Alumni card or record checked, purpose recorded'],
            ['Lab or event equipment vehicle', 'Company, number plate', 'Department approved, items counted at the gate, escort assigned'],
          ],
        },
        text: [EDIT],
      },
      {
        h2: 'Open days and seminars',
        text: ['Organisers can upload a guest list of up to 200 people at a time as a spreadsheet file. Every guest gets a QR pass with their own time window, and the gates scan passes instead of searching printed lists.'],
      },
      {
        h2: 'Lab equipment that has to come back',
        text: ['Supplies and event gear can be listed on an equipment pass when they arrive. At the exit the guard counts the same list again, and a difference is reported to the administrators.'],
      },
    ],
    faqs: [
      { q: 'Do students and staff need a pass?', a: 'No. VisitorPro is made for guests. The starting rules assume that students and staff show their university card at the gate; VisitorPro does not check those cards.' },
      { q: 'Can departments manage only their own guests?', a: 'Staff members can register and invite their own guests. Administrator tasks such as settings, reports and the audit log are kept to administrators.' },
    ],
    related: [`${HUB}/schools`, '/vehicle-equipment-passes', '/qr-gate-pass'],
  },
  {
    path: `${HUB}/hotels`,
    name: 'Hotels',
    title: 'Hotel Visitor and Vendor Gate Pass Software | VisitorPro',
    description: 'For the hotel back gate and lobby: supplier deliveries, banquet vendors with equipment lists, laundry counts, contractors and visitors to guests.',
    h1: 'Visitor and vendor management for hotels',
    answer: 'VisitorPro helps hotels control the back gate, where suppliers, banquet vendors, laundry and contractors come and go, as well as visitors to guests in the lobby. Every loaded vehicle can get an equipment pass, so what a vendor brings in is counted again on the way out.',
    blocks: [
      {
        h2: 'Banquet vendors: the same list in and out',
        text: [
          'An event crew may bring speakers, lights, staging and cables. The guard lists each item with its quantity at the entrance, with photos if you require them. After the event the same list is counted at the exit.',
          'If the counts differ, the guard has to write a note, and administrators are alerted. A pass still open at the end of the day also raises an alert.',
        ],
      },
      {
        h2: 'Hotel visits it is ready for',
        table: {
          caption: 'Starting visit types for hotels',
          head,
          rows: [
            ['Supplier delivery', 'Supplier, number plate', 'Purchase order matched, driver ID checked, store keeper at the bay'],
            ['Banquet or event vendor', 'Event or hall, number plate', 'Booking confirmed, equipment list taken, setup time approved'],
            ['Laundry collection', 'Laundry company, bags collected', 'Bag count matched with housekeeping, return time noted'],
            ['Guest visitor', 'Guest name, room number', 'Guest confirmed by room phone, ID kept at reception, visit ends by 10 PM'],
            ['Maintenance contractor', 'Company, work area', 'Work order seen, tools listed, escort assigned'],
          ],
        },
        text: [EDIT],
      },
      {
        h2: 'Visitors to guests',
        text: ['Reception records the visitor, the guest’s name and the room after the guest has confirmed by phone. The pass has an end time, and a visitor who stays longer is shown as an overstay.'],
      },
      {
        h2: 'Not a hotel booking system',
        text: ['VisitorPro does not handle reservations, room keys or guest check-in, and it does not connect to a property management system today. It covers visitors, vendors, vehicles and equipment at your gates.'],
      },
    ],
    faqs: [
      { q: 'Can the loading bay and the lobby be separate?', a: 'Yes. Add each as its own gate or desk. Passes for the loading bay are then refused in the lobby, and the other way round.' },
      { q: 'Can a regular supplier be invited in advance?', a: 'Yes. Staff can pre-register a visit for a day and time and send the driver a QR pass.' },
    ],
    related: ['/vehicle-equipment-passes', `${HUB}/warehouses`, '/qr-gate-pass'],
  },
  {
    path: `${HUB}/factories`,
    name: 'Factories',
    title: 'Factory Visitor and Contractor Management | VisitorPro',
    description: 'Contractor and visitor management for factories: checks for induction, PPE and permits before entry, material passes, and a roll call in an emergency.',
    h1: 'Visitor and contractor management for factories',
    answer: 'VisitorPro helps a factory gate confirm that contractors are ready to enter: induction done, PPE worn, permit seen. The guard ticks each check in the app before the visitor can be registered, and the visit is recorded with time, gate and guard.',
    blocks: [
      {
        h2: 'Before a contractor enters',
        steps: [
          ['Safety induction', 'The guard confirms that the induction has been completed.'],
          ['PPE', 'Helmet, vest and safety shoes are worn and checked.'],
          ['Permit to work', 'The permit is seen. For welding or cutting, the permit number is entered with the visit.'],
          ['Tools', 'Tools and equipment are listed, so they can be checked again at the exit.'],
        ],
        text: ['VisitorPro records that the guard made these checks. It does not issue permits or store training certificates.'],
      },
      {
        h2: 'Factory visits it is ready for',
        table: {
          caption: 'Starting visit types for factories',
          head,
          rows: [
            ['Contractor with induction', 'Company, work area', 'Induction, PPE, permit to work, tools listed'],
            ['Raw material delivery', 'Supplier, number plate', 'Weighbridge slip received, load matched to the purchase order'],
            ['Auditor or inspector', 'Organisation, departments', 'Authority letter seen, PPE worn, escort assigned'],
            ['Hot work visitor', 'Company, permit number', 'Permit valid, fire watch assigned, extinguisher on site'],
          ],
        },
        text: [EDIT],
      },
      {
        h2: 'Count people in an emergency',
        text: [
          'A guard or administrator starts a roll call from the app. It lists every visitor and contractor who is checked in, and several people can mark names as safe at the same time.',
          'If the network fails, the phone uses the last saved list and sends the marks later. The list can be exported as a file for your incident report.',
        ],
      },
      {
        h2: 'Material passes',
        text: ['Raw material, finished goods, contractor tools and scrap can each go on an equipment pass with a driver, a number plate and counted items.'],
      },
    ],
    faqs: [
      { q: 'Does the roll call include employees?', a: 'It includes the people who are checked in through VisitorPro, which means visitors and contractors. Use your attendance system for employees.' },
      { q: 'Can we add our own safety checks?', a: 'Yes. An administrator can edit the checklist for each kind of visit in the web console, and guards see the new version in the app.' },
    ],
    related: [`${HUB}/warehouses`, '/vehicle-equipment-passes', '/mobile-visitor-management'],
  },
  {
    path: `${HUB}/warehouses`,
    name: 'Warehouses',
    title: 'Warehouse Gate Pass and Truck Entry Software | VisitorPro',
    description: 'Gate control for warehouses: inbound and outbound trucks, driver and plate details, seal and licence checks, load counts, and alerts for overstays.',
    h1: 'Gate passes and visitor management for warehouses',
    answer: 'VisitorPro records every truck and visitor at a warehouse gate: who is driving, which vehicle, what it carries and when it left. Inbound and outbound loads each have their own checks, and item counts are compared before the pass is closed.',
    blocks: [
      {
        h2: 'Inbound and outbound trucks',
        table: {
          caption: 'Starting visit types for warehouses',
          head,
          rows: [
            ['Inbound truck', 'Carrier, number plate', 'Dock booking matched, seal number noted, driver licence seen'],
            ['Outbound pickup', 'Customer, number plate', 'Order released by the office, load counted at the dock, seal fitted'],
            ['Contractor', 'Company, work area', 'Work permit seen, tools listed, safety vest worn'],
            ['Auditor or inspector', 'Organisation, area', 'Authority letter seen, safety vest worn, escort assigned'],
          ],
        },
        text: [EDIT],
      },
      {
        h2: 'What the gate knows about each vehicle',
        list: [
          'Driver’s name, phone and ID number, with the ID number encrypted and hidden in lists',
          'Number plate, vehicle type and number of people',
          'Items and quantities, counted again at the exit',
          'Entry and exit times, the gate and the guard',
          'Photos of the vehicle and load, if you require them',
        ],
      },
      {
        h2: 'Trucks that stay too long',
        text: ['Each pass has an end time. A driver who is still on site after it is shown as an overstay, and an alert goes out if you have turned overstay alerts on. An equipment pass still open at the end of the day raises an alert too.'],
      },
      {
        h2: 'Where it fits',
        text: ['VisitorPro controls the gate. It is not a warehouse management system: it does not keep stock levels or book dock slots, and it has no connection to one today. The guard confirms the booking with your own schedule.'],
      },
    ],
    faqs: [
      { q: 'Does the gate need a computer?', a: 'No. A guard can do everything on an Android phone. The office can follow along in the web console.' },
      { q: 'Can counts be corrected after a pass is closed?', a: 'An administrator can reopen a closed pass. The change is written to the audit log.' },
    ],
    related: ['/vehicle-equipment-passes', `${HUB}/factories`, `${HUB}/hotels`],
  },
];
