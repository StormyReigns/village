import { tellOops } from '@/lib/oops-browser';

// Next runs this before the page's own code. An error no one caught, here or in a promise. One that an error screen caught is told of there.
addEventListener('error', (e) => { if (e.error) tellOops(e.error); });
addEventListener('unhandledrejection', (e) => tellOops(e.reason));
