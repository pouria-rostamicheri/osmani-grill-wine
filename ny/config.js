// Alt som kan endres uten å røre resten av koden.
window.OSMANI = {
  name: 'Osmani Grill & Wine',
  phone: '+4791900040',
  phoneText: '919 00 040',
  address: 'Elias Smiths vei 20D, 1337 Sandvika',
  orderUrl: 'https://sandvikaosmanikebab.winorder.no',
  siteUrl: 'https://pouria-rostamicheri.github.io/osmani-grill-wine/',

  // 0 = søndag … 6 = lørdag
  hours: {
    1: ['10:00', '21:00'],
    2: ['10:00', '21:00'],
    3: ['10:00', '21:00'],
    4: ['10:00', '21:00'],
    5: ['10:00', '22:00'],
    6: ['11:00', '22:00'],
    0: ['11:00', '21:00'],
  },
  // Dager med stengt eller andre tider: { '2027-05-17': null, '2027-12-24': ['11:00','15:00'] }
  specialDays: {},
  lastSeatingMinutes: 45, // siste bord så mange minutter før stengetid
  defaultTime: '18:00',   // tiden som er valgt når gjesten åpner skjemaet
  minuteStep: 15,         // minutter gjesten kan velge: 00, 15, 30, 45
  maxGuests: 12,

  // Vurdering vist på siden når googleApiKey er tom. Oppdater tallene og datoen selv.
  rating: { score: 4.2, count: 314, date: '2026-12-26' },

  // Pakker for selskap. Sett price til et tall (kroner per person) når prisen er klar.
  packages: [
    { id: 'persisk', img: 'superpers-ekte', price: null },
    { id: 'tyrkisk', img: 'supertyrk', price: null },
    { id: 'meze', img: 'persmeze-ekte', price: null },
  ],

  // Reservasjoner i konsollen. Tomt = gjesten sender reservasjonen som SMS.
  supabaseUrl: '',
  supabaseKey: '', // «publishable»/anon-nøkkelen, aldri «secret»/service_role

  // Google-anmeldelser direkte på siden. Tomt = lenke til Google.
  googleApiKey: '',
  googlePlaceId: 'ChIJIaAArZoTQUYRn4eztSthLkY',
};
