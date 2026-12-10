/**
 * Playbook data for the nine organization types.
 * GENERATED from TYPES in design/canvas/Main.dc.html (do not edit by hand; edit the canvas and re-run
 * the extraction, or move to server-provided playbooks in Phase 2). PRD section 6.
 * `live` mirrors the canvas tools screen's "Right now" row (hospital 11-13 and 17-19, school 13-15,
 * events capacity 300); it was added by hand in Milestone 6.
 */
import type { Playbook, OrgType } from './types';

export const PLAYBOOKS: Readonly<Record<OrgType, Playbook>> = {
  office: {
    type: 'office',
    label: 'Office',
    color: '#2456E8',
    tagline: 'Meetings, interviews, couriers and contractors, with host approval and NDAs.',
    equipmentPasses: true,
    equipmentPurposes: ['Event setup', 'Vendor delivery', 'Courier van', 'Maintenance'],
    purposes: ['Meeting', 'Interview', 'Vendor demo', 'Courier', 'IT contractor'],
    rules: [
      {
        label: 'Visiting hours',
        value: '9 AM to 6 PM',
      },
      {
        label: 'Host approval',
        value: 'Required before entry',
      },
      {
        label: 'Meeting rooms',
        value: '6 of 9 free',
      },
      {
        label: 'Guest Wi-Fi',
        value: 'Code valid for 4 hours',
      },
      {
        label: 'Visitor parking',
        value: '3 bays free',
      },
    ],
    scenarios: [
      {
        id: 'o1',
        name: 'Interview candidate',
        description: 'CV, ID and NDA, then escort to HR',
        equipmentPass: false,
        fields: [
          {
            label: 'Position applied for',
            placeholder: 'e.g. QA engineer',
          },
        ],
        checklist: [
          'CV and ID seen',
          'NDA signed on screen',
          'HR has confirmed the slot',
          'Escort assigned to the HR floor',
        ],
      },
      {
        id: 'o2',
        name: 'Client meeting',
        description: 'Host confirms, room and guest Wi-Fi',
        equipmentPass: false,
        fields: [
          {
            label: 'Meeting room',
            placeholder: 'e.g. Boardroom 2',
          },
          {
            label: 'Host',
            placeholder: 'Who they are meeting',
          },
        ],
        checklist: ['Host confirmed by app', 'Guest Wi-Fi code given', 'Visitor pass is worn'],
      },
      {
        id: 'o3',
        name: 'Courier drop-off',
        description: 'Parcel logged, no entry past the lobby',
        equipmentPass: false,
        fields: [
          {
            label: 'Courier company',
            placeholder: 'e.g. TCS',
          },
          {
            label: 'Parcel for',
            placeholder: 'Employee name',
          },
        ],
        checklist: ['Parcel photo and tag logged', 'Recipient notified', 'Courier stays in the lobby'],
      },
      {
        id: 'o4',
        name: 'IT or vendor contractor',
        description: 'Work permit, laptop serial and escort',
        equipmentPass: false,
        fields: [
          {
            label: 'Company',
            placeholder: 'Vendor name',
          },
          {
            label: 'Work area',
            placeholder: 'e.g. Server room',
          },
        ],
        checklist: ['ID checked', 'NDA signed', 'Laptop and tool serials recorded', 'Escort assigned'],
      },
      {
        id: 'o5',
        name: 'Board or VIP guest',
        description: 'Reserved parking and fast-lane pass',
        equipmentPass: false,
        fields: [
          {
            label: 'Meeting room',
            placeholder: 'e.g. Boardroom',
          },
          {
            label: 'Number of guests',
            placeholder: 'e.g. 4',
          },
        ],
        checklist: ['Host approved the list', 'Reserved parking given', 'Reception team told'],
      },
      {
        id: 'ev_office',
        name: 'Event company vehicle',
        description: 'Setup crew and equipment, listed in and out',
        equipmentPass: true,
        fields: [
          {
            label: 'Event company',
            placeholder: 'e.g. Bright Lights',
          },
          {
            label: 'Vehicle plate',
            placeholder: 'e.g. LHR-6620',
          },
        ],
        checklist: ['Event booking approved by the host', 'Setup window agreed', 'Escort assigned'],
      },
    ],
  },
  hotel: {
    type: 'hotel',
    label: 'Hotel',
    color: '#9A3412',
    tagline: 'Loaded vehicles at the back gate, equipment passes, banquet vendors and guest visitors.',
    equipmentPasses: true,
    equipmentPurposes: ['Supplier delivery', 'Event setup', 'Laundry', 'Maintenance'],
    purposes: ['Supplier delivery', 'Event setup', 'Laundry', 'Maintenance', 'Guest visitor'],
    rules: [
      {
        label: 'Loading bay hours',
        value: '6 AM to 11 AM',
      },
      {
        label: 'Bay slots',
        value: '2 of 4 free',
      },
      {
        label: 'Vehicles enter by',
        value: 'Back gate only',
      },
      {
        label: 'Guest visitors until',
        value: '10 PM',
      },
      {
        label: 'Equipment pass',
        value: 'Required for every loaded vehicle',
      },
    ],
    scenarios: [
      {
        id: 'h1',
        name: 'Supplier delivery',
        description: 'Match the load to the purchase order',
        equipmentPass: true,
        fields: [
          {
            label: 'Supplier',
            placeholder: 'e.g. Fresh Foods',
          },
          {
            label: 'Vehicle plate',
            placeholder: 'e.g. LEA-5521',
          },
        ],
        checklist: ['Purchase order matched', 'Driver ID checked', 'Store keeper is at the bay'],
      },
      {
        id: 'h2',
        name: 'Banquet or event vendor',
        description: 'Setup list in, same list out',
        equipmentPass: true,
        fields: [
          {
            label: 'Event or hall',
            placeholder: 'e.g. Grand Ballroom',
          },
          {
            label: 'Vehicle plate',
            placeholder: 'e.g. LHR-3380',
          },
        ],
        checklist: ['Booking confirmed', 'Equipment list taken', 'Setup window approved'],
      },
      {
        id: 'h3',
        name: 'Laundry collection',
        description: 'Bag count in and out',
        equipmentPass: false,
        fields: [
          {
            label: 'Laundry company',
            placeholder: 'e.g. Clean Co',
          },
          {
            label: 'Bags collected',
            placeholder: 'e.g. 18',
          },
        ],
        checklist: ['Bag count matched with housekeeping', 'Return time noted'],
      },
      {
        id: 'h4',
        name: 'Guest visitor',
        description: 'Guest confirms, ID kept at reception',
        equipmentPass: false,
        fields: [
          {
            label: 'Guest name',
            placeholder: 'Who they are visiting',
          },
          {
            label: 'Room number',
            placeholder: 'e.g. 412',
          },
        ],
        checklist: ['Guest confirmed by room phone', 'ID kept at reception', 'Visit ends by 10 PM'],
      },
      {
        id: 'h5',
        name: 'Maintenance contractor',
        description: 'Work order and tool list',
        equipmentPass: false,
        fields: [
          {
            label: 'Company',
            placeholder: 'Contractor name',
          },
          {
            label: 'Work area',
            placeholder: 'e.g. Kitchen',
          },
        ],
        checklist: ['Work order seen', 'Tools listed', 'Escort assigned'],
      },
    ],
  },
  hospital: {
    type: 'hospital',
    label: 'Hospital',
    color: '#0E7490',
    tagline: 'Visiting hours, wards and bed numbers, ICU approval and infection control.',
    equipmentPasses: true,
    equipmentPurposes: ['Medical supplies', 'Oxygen and gas', 'Equipment service', 'Ambulance'],
    purposes: ['Patient visit', 'Appointment', 'Medical rep', 'Supplier', 'Ambulance'],
    live: {
      kind: 'window',
      windows: [
        [660, 780],
        [1020, 1140],
      ],
      open: 'Visiting hours are open',
      closed: 'Outside visiting hours',
    },
    rules: [
      {
        label: 'Visiting hours',
        value: '11 AM to 1 PM and 5 PM to 7 PM',
      },
      {
        label: 'Visitors per patient',
        value: '2 at a time',
      },
      {
        label: 'ICU and isolation',
        value: 'Doctor approval first',
      },
      {
        label: 'Children under 12',
        value: 'Not allowed in wards',
      },
      {
        label: 'Masks and sanitizer',
        value: 'Required at the entrance',
      },
    ],
    scenarios: [
      {
        id: 'p1',
        name: 'Patient visit',
        description: 'Ward, bed and visiting-hour check',
        equipmentPass: false,
        fields: [
          {
            label: 'Patient name',
            placeholder: 'Who they are visiting',
          },
          {
            label: 'Ward and bed',
            placeholder: 'e.g. Ward 3, Bed 12',
          },
        ],
        checklist: [
          'Inside visiting hours',
          'Two visitors at most for this patient',
          'Mask worn and hands sanitized',
          'ID kept at the desk',
        ],
      },
      {
        id: 'p2',
        name: 'ICU or isolation visit',
        description: 'Doctor approval, gown and a short stay',
        equipmentPass: false,
        fields: [
          {
            label: 'Patient name',
            placeholder: 'Who they are visiting',
          },
          {
            label: 'Approved by',
            placeholder: 'Doctor or nurse in charge',
          },
        ],
        checklist: [
          'Approval from doctor or nurse',
          'Gown and mask worn',
          'One visitor only',
          '10 minute limit explained',
        ],
      },
      {
        id: 'p3',
        name: 'Outpatient appointment',
        description: 'Token and directions to the clinic',
        equipmentPass: false,
        fields: [
          {
            label: 'Clinic or doctor',
            placeholder: 'e.g. Cardiology',
          },
          {
            label: 'Appointment time',
            placeholder: 'e.g. 3:30 PM',
          },
        ],
        checklist: ['Appointment found', 'Token issued', 'Directed to the waiting area'],
      },
      {
        id: 'p4',
        name: 'Medical representative',
        description: 'Slot approved, samples declared',
        equipmentPass: false,
        fields: [
          {
            label: 'Company',
            placeholder: 'e.g. Getz Pharma',
          },
          {
            label: 'Doctor to see',
            placeholder: 'Doctor name',
          },
        ],
        checklist: ['Slot approved by the doctor', 'Samples declared at the desk', 'Badge is for the OPD floor only'],
      },
      {
        id: 'p5',
        name: 'Supply or ambulance vehicle',
        description: 'Gate permit and equipment pass',
        equipmentPass: true,
        fields: [
          {
            label: 'Company or ambulance no.',
            placeholder: 'e.g. AMB-114',
          },
          {
            label: 'Vehicle plate',
            placeholder: 'e.g. LEA-2204',
          },
        ],
        checklist: ['Gate permit seen', 'Driver ID checked', 'Vehicle is on the approved list'],
      },
      {
        id: 'ev_hospital',
        name: 'Event company vehicle',
        description: 'Setup crew and equipment, listed in and out',
        equipmentPass: true,
        fields: [
          {
            label: 'Event company',
            placeholder: 'e.g. Bright Lights',
          },
          {
            label: 'Vehicle plate',
            placeholder: 'e.g. LHR-6620',
          },
        ],
        checklist: ['Event booking approved by the host', 'Setup window agreed', 'Escort assigned'],
      },
    ],
  },
  school: {
    type: 'school',
    label: 'School',
    color: '#7C3AED',
    tagline: 'Safe pickup with an authorised guardian list and pickup codes.',
    equipmentPasses: true,
    equipmentPurposes: ['Event setup', 'Canteen supply', 'Stationery delivery', 'Maintenance'],
    purposes: ['Parent meeting', 'Pickup', 'Admission', 'Vendor', 'Event'],
    live: {
      kind: 'window',
      windows: [[780, 900]],
      open: 'Pickup window is open',
      closed: 'Class hours',
    },
    rules: [
      {
        label: 'Visitors allowed',
        value: '8 AM to 2 PM',
      },
      {
        label: 'Pickup time',
        value: '1:30 PM',
      },
      {
        label: 'Pickup',
        value: 'Authorised guardians only',
      },
      {
        label: 'Pickup code',
        value: 'Checked at the gate',
      },
      {
        label: 'Visitors',
        value: 'Escorted at all times',
      },
    ],
    scenarios: [
      {
        id: 's1',
        name: 'Student pickup',
        description: 'Guardian list, pickup code and photo ID',
        equipmentPass: false,
        fields: [
          {
            label: 'Student name and class',
            placeholder: 'e.g. Ayaan, Grade 4',
          },
          {
            label: 'Guardian relation',
            placeholder: 'e.g. Uncle',
          },
        ],
        checklist: [
          'Guardian is on the authorised list',
          'Pickup code matches',
          'Photo ID compared with the list',
          'Class teacher informed',
        ],
      },
      {
        id: 's2',
        name: 'Early dismissal',
        description: 'Parent call and principal slip',
        equipmentPass: false,
        fields: [
          {
            label: 'Student name and class',
            placeholder: 'e.g. Sara, Grade 7',
          },
          {
            label: 'Reason',
            placeholder: 'e.g. Doctor visit',
          },
        ],
        checklist: ['Parent approved by phone call', 'Principal slip received', 'Guardian ID checked'],
      },
      {
        id: 's3',
        name: 'Parent meeting',
        description: 'Appointment and escort to the class',
        equipmentPass: false,
        fields: [
          {
            label: 'Teacher',
            placeholder: 'Teacher name',
          },
          {
            label: 'Class',
            placeholder: 'e.g. Grade 5B',
          },
        ],
        checklist: ['Appointment found', 'Escort to the class', 'Visitor pass is worn'],
      },
      {
        id: 's4',
        name: 'Admission enquiry',
        description: 'Front office only',
        equipmentPass: false,
        fields: [
          {
            label: 'Child age or grade',
            placeholder: 'e.g. Grade 2',
          },
          {
            label: 'Contact number',
            placeholder: '+92 300 1234567',
          },
        ],
        checklist: ['Directed to the front office', 'Visitor pass is worn'],
      },
      {
        id: 's5',
        name: 'Vendor or delivery',
        description: 'Kept away from classrooms',
        equipmentPass: false,
        fields: [
          {
            label: 'Company',
            placeholder: 'Vendor name',
          },
          {
            label: 'Delivering to',
            placeholder: 'e.g. Canteen',
          },
        ],
        checklist: ['Delivery goes via the service gate', 'Not near classrooms', 'Staff escort assigned'],
      },
      {
        id: 'ev_school',
        name: 'Event company vehicle',
        description: 'Setup crew and equipment, listed in and out',
        equipmentPass: true,
        fields: [
          {
            label: 'Event company',
            placeholder: 'e.g. Bright Lights',
          },
          {
            label: 'Vehicle plate',
            placeholder: 'e.g. LHR-6620',
          },
        ],
        checklist: ['Event booking approved by the host', 'Setup window agreed', 'Escort assigned'],
      },
    ],
  },
  university: {
    type: 'university',
    label: 'University',
    color: '#0F4C81',
    tagline: 'Campus gates with student and staff cards, guest passes, hostel visits and lab deliveries.',
    equipmentPasses: true,
    equipmentPurposes: ['Lab equipment', 'Event setup', 'Vendor delivery', 'Maintenance'],
    purposes: ['Admission', 'Faculty meeting', 'Seminar or event', 'Hostel visit', 'Interview', 'Vendor'],
    rules: [
      {
        label: 'Campus hours',
        value: '7 AM to 8 PM',
      },
      {
        label: 'Students and staff',
        value: 'University card at the gate',
      },
      {
        label: 'Guests',
        value: 'CNIC and a host department',
      },
      {
        label: 'Hostel visitors',
        value: 'Warden approval, until 6 PM',
      },
      {
        label: 'Vehicles',
        value: 'Campus sticker or gate pass',
      },
    ],
    scenarios: [
      {
        id: 'u1',
        name: 'Admission visitor',
        description: 'Applicants and parents to the admissions office',
        equipmentPass: false,
        fields: [
          {
            label: 'Applicant name',
            placeholder: 'e.g. Hamza Ali',
          },
          {
            label: 'Programme',
            placeholder: 'e.g. BS Computer Science',
          },
        ],
        checklist: ['Directed to the admissions office', 'CNIC or B-form checked', 'Visitor pass is worn'],
      },
      {
        id: 'u2',
        name: 'Hostel visit',
        description: 'Warden approval and visiting hours',
        equipmentPass: false,
        fields: [
          {
            label: 'Student name and hostel',
            placeholder: 'e.g. Ali, Hostel 3',
          },
          {
            label: 'Relation',
            placeholder: 'e.g. Brother',
          },
        ],
        checklist: [
          'Warden approved the visit',
          'Within hostel visiting hours',
          'CNIC checked',
          'Visit written in the hostel register',
        ],
      },
      {
        id: 'u3',
        name: 'Faculty meeting',
        description: 'The host department confirms',
        equipmentPass: false,
        fields: [
          {
            label: 'Department',
            placeholder: 'e.g. Physics',
          },
          {
            label: 'Faculty member',
            placeholder: 'Name',
          },
        ],
        checklist: ['Host department confirmed', 'Directions or escort given', 'Visitor pass is worn'],
      },
      {
        id: 'u4',
        name: 'Seminar or event guest',
        description: 'Guest list from the organising society',
        equipmentPass: false,
        fields: [
          {
            label: 'Event',
            placeholder: 'e.g. Career fair',
          },
          {
            label: 'Organiser',
            placeholder: 'e.g. Career services',
          },
        ],
        checklist: ['Name is on the guest list', 'CNIC checked', 'Event pass issued'],
      },
      {
        id: 'u5',
        name: 'Alumni visit',
        description: 'Alumni card or degree record',
        equipmentPass: false,
        fields: [
          {
            label: 'Graduation year',
            placeholder: 'e.g. 2019',
          },
          {
            label: 'Visiting',
            placeholder: 'e.g. Registrar office',
          },
        ],
        checklist: ['Alumni card or record checked', 'Purpose recorded', 'Visitor pass is worn'],
      },
      {
        id: 'ev_university',
        name: 'Lab or event equipment vehicle',
        description: 'Supplies and setup gear, listed in and out',
        equipmentPass: true,
        fields: [
          {
            label: 'Company',
            placeholder: 'e.g. Scientific Supplies',
          },
          {
            label: 'Vehicle plate',
            placeholder: 'e.g. LEA-4521',
          },
        ],
        checklist: ['Delivery approved by the department', 'Items counted at the gate', 'Escort assigned'],
      },
    ],
  },
  factory: {
    type: 'factory',
    label: 'Factory',
    color: '#B45309',
    tagline: 'Safety induction, PPE checks, permits to work and material passes.',
    equipmentPasses: true,
    equipmentPurposes: ['Raw material', 'Finished goods', 'Contractor tools', 'Scrap removal'],
    purposes: ['Contractor', 'Raw material', 'Audit', 'Inspection', 'Training'],
    rules: [
      {
        label: 'PPE required',
        value: 'Helmet, vest and safety shoes',
      },
      {
        label: 'Safety induction',
        value: 'Valid for 12 months',
      },
      {
        label: 'Hot work',
        value: 'Needs a permit to work',
      },
      {
        label: 'Forklift zones',
        value: 'Escort only',
      },
      {
        label: 'Phones in production',
        value: 'Not allowed',
      },
    ],
    scenarios: [
      {
        id: 'f1',
        name: 'Contractor with induction',
        description: 'Induction, PPE and permit to work',
        equipmentPass: false,
        fields: [
          {
            label: 'Company',
            placeholder: 'Contractor name',
          },
          {
            label: 'Work area',
            placeholder: 'e.g. Boiler room',
          },
        ],
        checklist: [
          'Safety induction completed',
          'PPE worn and checked',
          'Permit to work seen',
          'Tools and equipment listed',
        ],
      },
      {
        id: 'f2',
        name: 'Raw material delivery',
        description: 'Weighbridge slip and load match',
        equipmentPass: true,
        fields: [
          {
            label: 'Supplier',
            placeholder: 'e.g. Steel Traders',
          },
          {
            label: 'Vehicle plate',
            placeholder: 'e.g. LEB-7714',
          },
        ],
        checklist: ['Weighbridge slip received', 'Load matched to the purchase order'],
      },
      {
        id: 'f3',
        name: 'Auditor or inspector',
        description: 'Escort and restricted-area list',
        equipmentPass: false,
        fields: [
          {
            label: 'Organisation',
            placeholder: 'e.g. ISO auditor',
          },
          {
            label: 'Departments',
            placeholder: 'e.g. Quality, Stores',
          },
        ],
        checklist: ['Authority letter seen', 'PPE worn', 'Escort assigned'],
      },
      {
        id: 'f4',
        name: 'Hot work visitor',
        description: 'Welding or cutting on site',
        equipmentPass: false,
        fields: [
          {
            label: 'Company',
            placeholder: 'Contractor name',
          },
          {
            label: 'Permit number',
            placeholder: 'e.g. HW-208',
          },
        ],
        checklist: ['Hot work permit valid', 'Fire watch assigned', 'Extinguisher on site'],
      },
      {
        id: 'ev_factory',
        name: 'Event company vehicle',
        description: 'Setup crew and equipment, listed in and out',
        equipmentPass: true,
        fields: [
          {
            label: 'Event company',
            placeholder: 'e.g. Bright Lights',
          },
          {
            label: 'Vehicle plate',
            placeholder: 'e.g. LHR-6620',
          },
        ],
        checklist: ['Event booking approved by the host', 'Setup window agreed', 'Escort assigned'],
      },
    ],
  },
  warehouse: {
    type: 'warehouse',
    label: 'Warehouse',
    color: '#047857',
    tagline: 'Dock slots, truck seals, driver details and load counts in and out.',
    equipmentPasses: true,
    equipmentPurposes: ['Inbound load', 'Outbound load', 'Return goods', 'Maintenance'],
    purposes: ['Pickup', 'Delivery', 'Inspection', 'Driver', 'Contractor'],
    rules: [
      {
        label: 'Dock slots',
        value: '3 of 5 free',
      },
      {
        label: 'Gate to dock time',
        value: 'Within 20 minutes',
      },
      {
        label: 'Seal check',
        value: 'Required on every truck',
      },
      {
        label: 'Driver licence',
        value: 'Must be shown',
      },
      {
        label: 'Overstay alert',
        value: 'After 90 minutes',
      },
    ],
    scenarios: [
      {
        id: 'w1',
        name: 'Inbound truck',
        description: 'Booking, seal number and driver licence',
        equipmentPass: true,
        fields: [
          {
            label: 'Carrier',
            placeholder: 'e.g. Swift Cargo',
          },
          {
            label: 'Vehicle plate',
            placeholder: 'e.g. LEA-9981',
          },
        ],
        checklist: ['Dock booking matched', 'Seal number noted', 'Driver licence seen'],
      },
      {
        id: 'w2',
        name: 'Outbound pickup',
        description: 'Order released and load counted',
        equipmentPass: true,
        fields: [
          {
            label: 'Customer',
            placeholder: 'e.g. Daraz Fleet',
          },
          {
            label: 'Vehicle plate',
            placeholder: 'e.g. LHR-3302',
          },
        ],
        checklist: ['Order released by the office', 'Load counted at the dock', 'Seal fitted'],
      },
      {
        id: 'w3',
        name: 'Auditor or inspector',
        description: 'Escorted walk-through',
        equipmentPass: false,
        fields: [
          {
            label: 'Organisation',
            placeholder: 'e.g. Insurance surveyor',
          },
          {
            label: 'Area',
            placeholder: 'e.g. Cold store',
          },
        ],
        checklist: ['Authority letter seen', 'Safety vest worn', 'Escort assigned'],
      },
      {
        id: 'w4',
        name: 'Contractor',
        description: 'Permit and tool list',
        equipmentPass: false,
        fields: [
          {
            label: 'Company',
            placeholder: 'Contractor name',
          },
          {
            label: 'Work area',
            placeholder: 'e.g. Racking bay 4',
          },
        ],
        checklist: ['Work permit seen', 'Tools listed', 'Safety vest worn'],
      },
      {
        id: 'ev_warehouse',
        name: 'Event company vehicle',
        description: 'Setup crew and equipment, listed in and out',
        equipmentPass: true,
        fields: [
          {
            label: 'Event company',
            placeholder: 'e.g. Bright Lights',
          },
          {
            label: 'Vehicle plate',
            placeholder: 'e.g. LHR-6620',
          },
        ],
        checklist: ['Event booking approved by the host', 'Setup window agreed', 'Escort assigned'],
      },
    ],
  },
  residential: {
    type: 'residential',
    label: 'Residential',
    color: '#BE185D',
    tagline: 'Resident approval for guests, deliveries and monthly passes for domestic staff.',
    equipmentPasses: true,
    equipmentPurposes: ['Moving in', 'Moving out', 'Renovation', 'Large delivery'],
    purposes: ['Guest', 'Delivery', 'Domestic help', 'Moving', 'Contractor'],
    rules: [
      {
        label: 'Guests',
        value: 'Resident must approve',
      },
      {
        label: 'Quiet hours',
        value: '11 PM to 6 AM',
      },
      {
        label: 'Delivery riders',
        value: 'Stop at the gate',
      },
      {
        label: 'Moving trucks',
        value: '9 AM to 5 PM only',
      },
      {
        label: 'Domestic staff',
        value: 'Monthly pass',
      },
    ],
    scenarios: [
      {
        id: 'r1',
        name: 'Guest visit',
        description: 'Resident approves in the app',
        equipmentPass: false,
        fields: [
          {
            label: 'Flat number',
            placeholder: 'e.g. B-204',
          },
          {
            label: 'Resident name',
            placeholder: 'Who they are visiting',
          },
        ],
        checklist: ['Resident approved by app or call', 'ID kept at the gate', 'Vehicle plate noted'],
      },
      {
        id: 'r2',
        name: 'Delivery rider',
        description: 'Resident told, drop at the gate',
        equipmentPass: false,
        fields: [
          {
            label: 'Company',
            placeholder: 'e.g. foodpanda',
          },
          {
            label: 'Flat number',
            placeholder: 'e.g. A-101',
          },
        ],
        checklist: ['Resident notified', 'Handed over at the gate'],
      },
      {
        id: 'r3',
        name: 'Domestic help',
        description: 'Monthly pass with ID on file',
        equipmentPass: false,
        fields: [
          {
            label: 'Employer flat',
            placeholder: 'e.g. C-310',
          },
          {
            label: 'Role',
            placeholder: 'e.g. Cook',
          },
        ],
        checklist: ['ID copy on file', 'Employer approved', 'Monthly pass issued'],
      },
      {
        id: 'r4',
        name: 'Moving truck',
        description: 'Permit, lift booking and load list',
        equipmentPass: true,
        fields: [
          {
            label: 'Flat number',
            placeholder: 'e.g. D-12',
          },
          {
            label: 'Vehicle plate',
            placeholder: 'e.g. LEA-8801',
          },
        ],
        checklist: ['Move permit seen', 'Lift booked', 'Move time approved by the society'],
      },
      {
        id: 'ev_residential',
        name: 'Event company vehicle',
        description: 'Setup crew and equipment, listed in and out',
        equipmentPass: true,
        fields: [
          {
            label: 'Event company',
            placeholder: 'e.g. Bright Lights',
          },
          {
            label: 'Vehicle plate',
            placeholder: 'e.g. LHR-6620',
          },
        ],
        checklist: ['Event booking approved by the host', 'Setup window agreed', 'Escort assigned'],
      },
    ],
  },
  events: {
    type: 'events',
    label: 'Events',
    color: '#C2410C',
    tagline: 'Ticket and guest list checks, VIP zones, crew access and vendor load-in.',
    equipmentPasses: true,
    equipmentPurposes: ['Stage and sound', 'Catering', 'Decor', 'Artist equipment'],
    purposes: ['Guest', 'VIP', 'Crew', 'Vendor', 'Press'],
    live: {
      kind: 'capacity',
      capacity: 300,
    },
    rules: [
      {
        label: 'Capacity',
        value: '300 people',
      },
      {
        label: 'Ticket scan',
        value: 'Required at the door',
      },
      {
        label: 'VIP lounge',
        value: 'Wristband needed',
      },
      {
        label: 'Crew and vendors',
        value: 'Separate gate',
      },
      {
        label: 'Re-entry',
        value: 'Stamp and wristband',
      },
    ],
    scenarios: [
      {
        id: 'e1',
        name: 'Ticket holder',
        description: 'Scan the ticket and check the list',
        equipmentPass: false,
        fields: [
          {
            label: 'Ticket or booking no.',
            placeholder: 'e.g. TK-4471',
          },
          {
            label: 'Seat or section',
            placeholder: 'e.g. Section B',
          },
        ],
        checklist: ['Ticket scanned and valid', 'ID matches the booking', 'Wristband fitted'],
      },
      {
        id: 'e2',
        name: 'VIP guest',
        description: 'Lounge access and escort',
        equipmentPass: false,
        fields: [
          {
            label: 'Invited by',
            placeholder: 'Host name',
          },
          {
            label: 'Number of guests',
            placeholder: 'e.g. 2',
          },
        ],
        checklist: ['Name on the VIP list', 'VIP wristband given', 'Lounge host informed'],
      },
      {
        id: 'e3',
        name: 'Crew or artist',
        description: 'Backstage pass at the crew gate',
        equipmentPass: false,
        fields: [
          {
            label: 'Role',
            placeholder: 'e.g. Sound engineer',
          },
          {
            label: 'Company',
            placeholder: 'e.g. Live Events Co',
          },
        ],
        checklist: ['Crew list matched', 'Backstage pass issued', 'Crew gate used'],
      },
      {
        id: 'e4',
        name: 'Vendor load-in',
        description: 'Setup list in, same list out',
        equipmentPass: true,
        fields: [
          {
            label: 'Vendor',
            placeholder: 'e.g. Bright Lights',
          },
          {
            label: 'Vehicle plate',
            placeholder: 'e.g. LHR-6620',
          },
        ],
        checklist: ['Vendor booked on the list', 'Setup window agreed'],
      },
    ],
  },
};
