import type { FaqItem } from '../components/FaqList';

export const faqs: FaqItem[] = [
  {
    question: 'Is ReLoop Tech taking real repairs yet?',
    answer:
      'This website is a working prototype for the ReLoop Tech concept. The booking flow is functional in the demo and saves bookings to the prototype server, but it is not yet taking real repair jobs or payments. Prices, warranty terms and impact figures are planning estimates.',
  },
  {
    question: 'How much will my repair cost?',
    answer:
      'The prices on this site are from-prices for common repairs. We assess your device first, then confirm the exact quote before any work starts. If the job turns out to be different, you can approve the new quote or walk away. The £25 diagnostic fee is credited against the repair if you go ahead.',
  },
  {
    question: 'How does the 15% student discount work?',
    answer:
      'Tick the student box when you book. A university email ending in .ac.uk verifies the discount instantly. With any other email, the discount is reserved and you bring your student ID when you drop off or collect the device. The discount applies to the repair price and is recalculated on our server when you confirm.',
  },
  {
    question: 'What if I do not know what is wrong with my device?',
    answer:
      'Book the diagnostic assessment for your phone or laptop. We check the fault, explain the likely cause and send a written quote before doing any repair work. You are not committed to the repair at that point.',
  },
  {
    question: 'How does the campus pop-up work?',
    answer:
      'The pop-up runs on Wednesdays during term time, with a limited number of pre-booked slots. Choose “Campus pop-up” when booking, then pick an available Wednesday. We confirm the exact campus desk location before your session.',
  },
  {
    question: 'How does postal repair work?',
    answer:
      'Choose “Post it in”, select a weekday and we will send the studio address and a packing guide. Use a tracked service and allow three to five working days once your device arrives. We confirm the quote before starting and return the device with tracked delivery. This is a planned service for launch.',
  },
  {
    question: 'What does the 6-month warranty cover?',
    answer:
      'The planned warranty covers the replacement parts we supply and the workmanship of the repair for six months. It does not cover new accidental damage, liquid damage, misuse or faults unrelated to the original repair. We will explain the exact terms before you approve any work.',
  },
  {
    question: 'What happens to the old parts?',
    answer:
      'Replaced screens, batteries and other components are kept separate and sent to a WEEE-authorised recycling partner rather than thrown away. Batteries are handled as hazardous waste. The recycling partner and collection process are still being finalised for launch.',
  },
  {
    question: 'Can I change or cancel my booking?',
    answer:
      'Yes. Use “Manage booking” with your reference and the email you booked with. You can view the details or cancel, which frees the slot for someone else. To change the time, cancel and make a new booking.',
  },
  {
    question: 'Do you repair every phone and laptop model?',
    answer:
      'We start with the common repairs and brands listed on the repairs page. Some models need a specific part ordered in, which can change the price or timing. If your model is not listed, email hello@relooptech.co.uk with the make and model before booking.',
  },
  {
    question: 'Should I back up my data first?',
    answer:
      'Yes. Please back up anything important before handing over your device. Most listed repairs do not touch your storage, but no repair can guarantee data preservation. We will never ask for your passwords unless a diagnostic genuinely requires them.',
  },
  {
    question: 'Where is the studio?',
    answer:
      'The studio is in East London. For security, the exact address and check-in details are shared after you book a slot. The campus pop-up location is confirmed in the same way.',
  },
];
