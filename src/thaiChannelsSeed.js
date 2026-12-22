// Curated baseline of Thai Digital TV & public channels with official YouTube handles for hybrid fallback
const THAI_CHANNELS_SEED = [
  {
    id: 'nbt2',
    number: '2',
    name: 'NBT 2HD (สถานีวิทยุโทรทัศน์แห่งประเทศไทย)',
    shortName: 'NBT 2HD',
    category: 'ข่าวสาร',
    keywords: ['nbt2hd', 'nbt2', 'nbt'],
    youtubeHandle: '@NBT2HD',
    hlsStreams: []
  },
  {
    id: 'thaipbs',
    number: '3',
    name: 'Thai PBS (ไทยพีบีเอส)',
    shortName: 'Thai PBS',
    category: 'ข่าวสาร',
    keywords: ['thaipbs', 'thai pbs'],
    youtubeHandle: '@ThaiPBS',
    hlsStreams: []
  },
  {
    id: 'tv5',
    number: '5',
    name: 'TV5 HD (ททบ.5)',
    shortName: 'ททบ.5',
    category: 'ทั่วไป',
    keywords: ['channel5', 'tv5hd', 'ททบ'],
    youtubeHandle: '@TV5HDOnline',
    hlsStreams: []
  },
  {
    id: 'tnn16',
    number: '16',
    name: 'TNN ช่อง 16',
    shortName: 'TNN 16',
    category: 'ข่าวสาร',
    keywords: ['tnn', 'tnn16', 'tnn 16'],
    youtubeHandle: '@TNN.Online',
    hlsStreams: []
  },
  {
    id: 'new18',
    number: '18',
    name: 'JKN 18',
    shortName: 'JKN 18',
    category: 'ข่าวสาร',
    keywords: ['jkn18', 'new18', 'jkn 18'],
    youtubeHandle: null,
    hlsStreams: []
  },
  {
    id: 'nation22',
    number: '22',
    name: 'Nation TV 22 (เนชั่นทีวี)',
    shortName: 'Nation 22',
    category: 'ข่าวสาร',
    keywords: ['nation', 'nationtv', 'nation 22'],
    youtubeHandle: '@NationTV22',
    hlsStreams: []
  },
  {
    id: 'workpoint23',
    number: '23',
    name: 'Workpoint TV 23 (เวิร์คพอยท์)',
    shortName: 'Workpoint 23',
    category: 'บันเทิง',
    keywords: ['workpoint', 'workpoint23'],
    youtubeHandle: '@WorkpointOfficial',
    hlsStreams: []
  },
  {
    id: 'true4u24',
    number: '24',
    name: 'True4U ช่อง 24',
    shortName: 'True4U 24',
    category: 'บันเทิง',
    keywords: ['true4u', 'true 4u'],
    youtubeHandle: '@True4U',
    hlsStreams: []
  },
  {
    id: 'gmm25',
    number: '25',
    name: 'GMM 25',
    shortName: 'GMM 25',
    category: 'บันเทิง',
    keywords: ['gmm25', 'gmm 25'],
    youtubeHandle: '@GMM25Thailand',
    hlsStreams: []
  },
  {
    id: 'ch8',
    number: '27',
    name: 'ช่อง 8 (CH8)',
    shortName: 'ช่อง 8',
    category: 'บันเทิง',
    keywords: ['channel8', 'thaich8', 'ช่อง8'],
    youtubeHandle: '@thaich8',
    hlsStreams: []
  },
  {
    id: 'mono29',
    number: '29',
    name: 'MONO 29',
    shortName: 'MONO 29',
    category: 'บันเทิง',
    keywords: ['mono29', 'mono 29'],
    youtubeHandle: '@Mono29TV',
    hlsStreams: []
  },
  {
    id: 'mcot30',
    number: '30',
    name: 'ช่อง 9 MCOT HD',
    shortName: 'MCOT 30',
    category: 'ทั่วไป',
    keywords: ['mcot', 'ch9', 'channel 9', '9mcot'],
    youtubeHandle: '@9MCOT',
    hlsStreams: []
  },
  {
    id: 'one31',
    number: '31',
    name: 'ช่องวัน 31 (One31)',
    shortName: 'One 31',
    category: 'บันเทิง',
    keywords: ['one31', 'one 31'],
    youtubeHandle: '@one31official',
    officialWatchUrl: 'https://www.one31.net/live',
    hlsStreams: []
  },
  {
    id: 'thairath32',
    number: '32',
    name: 'ไทยรัฐทีวี 32 (Thairath TV)',
    shortName: 'ไทยรัฐ 32',
    category: 'ข่าวสาร',
    keywords: ['thairath', 'thairathtv'],
    youtubeHandle: '@thairath',
    officialWatchUrl: 'https://www.thairath.co.th/tv/live',
    hlsStreams: []
  },
  {
    id: 'ch3',
    number: '33',
    name: 'ช่อง 3 HD (3Plus)',
    shortName: 'ช่อง 3 HD',
    category: 'บันเทิง',
    keywords: ['channel3', 'ch3hd', '3hd', '33hd'],
    youtubeHandle: '@Ch3Thailand',
    officialWatchUrl: 'https://ch3plus.com/live',
    hlsStreams: []
  },
  {
    id: 'amarin34',
    number: '34',
    name: 'อมรินทร์ทีวี 34 (Amarin TV)',
    shortName: 'Amarin 34',
    category: 'ข่าวสาร',
    keywords: ['amarin', 'amarintv'],
    youtubeHandle: '@AMARINTVHD',
    hlsStreams: []
  },
  {
    id: 'ch7',
    number: '35',
    name: 'ช่อง 7 HD (Ch7HD)',
    shortName: 'ช่อง 7 HD',
    category: 'บันเทิง',
    keywords: ['channel7', 'ch7hd', '7hd'],
    youtubeHandle: '@Ch7HD',
    hlsStreams: []
  },
  {
    id: 'pptv36',
    number: '36',
    name: 'PPTV HD 36',
    shortName: 'PPTV 36',
    category: 'กีฬา',
    keywords: ['pptv', 'pptvhd36', 'pptv36'],
    youtubeHandle: '@PPTVHD36',
    logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/38/PPTV_HD_36_Logo.svg/512px-PPTV_HD_36_Logo.svg.png',
    hlsStreams: []
  },
  // Curated 24/7 YouTube Live channels (International, Science, Music)
  {
    id: 'yt-lofi',
    number: '201',
    name: 'Lofi Girl — เพลง Lo-Fi ฟังชิล 24 ชม.',
    shortName: 'Lofi Girl',
    category: 'YouTube Live',
    keywords: ['lofigirl'],
    youtubeHandle: '@LofiGirl',
    logo: 'https://yt3.googleusercontent.com/ytc/AIdro_lA3Q6sS0hO0lM4yN8r0B1E4v1yN8n0v0Z0z0A=s176-c-k-c0x00ffffff-no-rj',
    hlsStreams: []
  },
  {
    id: 'yt-nasa',
    number: '202',
    name: 'NASA Live — อวกาศและสถานี ISS 24 ชม.',
    shortName: 'NASA Live',
    category: 'YouTube Live',
    keywords: ['nasalive'],
    youtubeHandle: '@NASA',
    logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e5/NASA_logo.svg/240px-NASA_logo.svg.png',
    hlsStreams: []
  },
  {
    id: 'yt-aje',
    number: '203',
    name: 'Al Jazeera English — ข่าวต่างประเทศ 24 ชม.',
    shortName: 'Al Jazeera',
    category: 'YouTube Live',
    keywords: ['aljazeeraenglish'],
    youtubeHandle: '@AlJazeeraEnglish',
    logo: 'https://upload.wikimedia.org/wikipedia/en/thumb/f/f2/Aljazeera_eng.svg/240px-Aljazeera_eng.svg.png',
    hlsStreams: []
  },
  {
    id: 'yt-sky',
    number: '204',
    name: 'Sky News — ข่าวต่างประเทศ 24 ชม.',
    shortName: 'Sky News',
    category: 'YouTube Live',
    keywords: ['skynews'],
    youtubeHandle: '@SkyNews',
    logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/d/de/Sky-news-logo.svg/240px-Sky-news-logo.svg.png',
    hlsStreams: []
  },
  {
    id: 'yt-dw',
    number: '205',
    name: 'DW News — ข่าวต่างประเทศ 24 ชม.',
    shortName: 'DW News',
    category: 'YouTube Live',
    keywords: ['dwnews'],
    youtubeHandle: '@DWNews',
    logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/75/Deutsche_Welle_symbol_2012.svg/240px-Deutsche_Welle_symbol_2012.svg.png',
    hlsStreams: []
  },
  {
    id: 'yt-euronews',
    number: '206',
    name: 'Euronews — ข่าวต่างประเทศ 24 ชม.',
    shortName: 'Euronews',
    category: 'YouTube Live',
    keywords: ['euronews'],
    youtubeHandle: '@euronews',
    logo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/0/0a/Euronews._2016_alternative_logo.svg/240px-Euronews._2016_alternative_logo.svg.png',
    hlsStreams: []
  }
];

module.exports = { THAI_CHANNELS_SEED };
