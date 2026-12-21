import { IssueCategory, IssueSeverity, IssueStatus, SupportedLanguage } from '../types';

export interface LanguageOption {
  code: SupportedLanguage;
  label: string;
  nativeLabel: string;
}

export const LANGUAGES: LanguageOption[] = [
  { code: 'en', label: 'English', nativeLabel: 'English' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी' },
  { code: 'mr', label: 'Marathi', nativeLabel: 'मराठी' },
  { code: 'es', label: 'Spanish', nativeLabel: 'Español' },
  { code: 'fr', label: 'French', nativeLabel: 'Français' },
  { code: 'ta', label: 'Tamil', nativeLabel: 'தமிழ்' },
];

export interface TranslationDict {
  brandName: string;
  nav: {
    home: string;
    explore: string;
    report: string;
    map: string;
    trending: string;
    myComplaints: string;
    notifications: string;
    feedback: string;
    profile: string;
    authority: string;
    admin: string;
  };
  auth: {
    signIn: string;
    signOut: string;
    continueWithGoogle: string;
    emailSignIn: string;
    createAccount: string;
    forgotPassword: string;
    email: string;
    password: string;
    fullName: string;
    signInPrompt: string;
    emailNote: string;
    resetSent: string;
  };
  hero: {
    title: string;
    subtitle: string;
    reportCta: string;
    exploreCta: string;
    demoBanner: string;
    loadDemoCta: string;
  };
  stats: {
    totalReported: string;
    resolved: string;
    pending: string;
    critical: string;
    civicHealth: string;
    avgResolution: string;
  };
  ranking: {
    smart: string;
    supported: string;
    newest: string;
    priority: string;
    smartScore: string;
    whyRanked: string;
    trendingLabel: string;
  };
  actions: {
    support: string;
    supported: string;
    follow: string;
    following: string;
    comment: string;
    share: string;
    viewDetails: string;
    submitReport: string;
    analyzeAI: string;
    detectLocation: string;
    confirmResolved: string;
    reopenIssue: string;
    flagSuspicious: string;
    save: string;
    cancel: string;
    generateInsights: string;
  };
  report: {
    title: string;
    subtitle: string;
    issueTitle: string;
    description: string;
    notes: string;
    category: string;
    severity: string;
    uploadPhotos: string;
    emergencyToggle: string;
    emergencyWarning: string;
    locationHeading: string;
    address: string;
    city: string;
    state: string;
    pinCode: string;
    duplicateAlert: string;
    supportExisting: string;
    continueNew: string;
    aiSuggestions: string;
    analyzing: string;
  };
  sections: {
    trendingNow: string;
    recentReports: string;
    nearbyIssues: string;
    healthIndexTitle: string;
    healthMethodology: string;
    commentsHeading: string;
    timelineHeading: string;
    internalNotesHeading: string;
    leaderboardTitle: string;
    noIssuesFound: string;
    searchPlaceholder: string;
  };
  categories: Record<IssueCategory, string>;
  statuses: Record<IssueStatus, string>;
  severities: Record<IssueSeverity, string>;
}

export const TRANSLATIONS: Record<SupportedLanguage, TranslationDict> = {
  en: {
    brandName: 'CivNora',
    nav: {
      home: 'Home',
      explore: 'Explore Issues',
      report: 'Report an Issue',
      map: 'Map View',
      trending: 'Trending',
      myComplaints: 'My Complaints',
      notifications: 'Notifications',
      feedback: 'Feedback',
      profile: 'My Profile',
      authority: 'Authority Portal',
      admin: 'Super Admin',
    },
    auth: {
      signIn: 'Sign In',
      signOut: 'Sign Out',
      continueWithGoogle: 'Continue with Google',
      emailSignIn: 'Email Sign In',
      createAccount: 'Create Account',
      forgotPassword: 'Forgot password?',
      email: 'Email address',
      password: 'Password',
      fullName: 'Full name',
      signInPrompt: 'Sign in to report issues, support community complaints, comment, and track updates.',
      emailNote: 'Email/password sign-in requires enabling the Email/Password provider in Firebase Authentication console. Google Sign-In is ready immediately.',
      resetSent: 'Password reset link sent to your email address.',
    },
    hero: {
      title: 'Transparent civic reporting for safer, cleaner cities',
      subtitle: 'Report infrastructure problems with photo evidence and GPS precision. Support neighborhood priorities, track verified municipal action, and confirm resolutions.',
      reportCta: 'Report an Issue',
      exploreCta: 'Explore Issues',
      demoBanner: 'Showing clearly marked demonstration data. Sign in to submit live complaints and interact with Firestore.',
      loadDemoCta: 'Load Sample City Data',
    },
    stats: {
      totalReported: 'Total Reported',
      resolved: 'Resolved',
      pending: 'Pending Active',
      critical: 'Critical Issues',
      civicHealth: 'Civic Health Index',
      avgResolution: 'Avg Resolution Time',
    },
    ranking: {
      smart: 'Smart Ranking',
      supported: 'Most Supported',
      newest: 'Newest',
      priority: 'Highest Priority',
      smartScore: 'Smart Score',
      whyRanked: 'Why ranked here',
      trendingLabel: 'Trending',
    },
    actions: {
      support: 'Support',
      supported: 'Supported',
      follow: 'Follow',
      following: 'Following',
      comment: 'Comment',
      share: 'Share',
      viewDetails: 'View Details',
      submitReport: 'Submit Report',
      analyzeAI: 'Analyze with AI',
      detectLocation: 'Detect My Location',
      confirmResolved: 'Confirm Resolved',
      reopenIssue: 'Flag Unresolved & Reopen',
      flagSuspicious: 'Flag Issue',
      save: 'Save Changes',
      cancel: 'Cancel',
      generateInsights: 'Generate AI Insights',
    },
    report: {
      title: 'Report a Civic Issue',
      subtitle: 'Add photos, pinpoint the exact street location, and let our triage assistant suggest category, severity, and nearby duplicates.',
      issueTitle: 'Issue title',
      description: 'Detailed description',
      notes: 'Additional notes (optional)',
      category: 'Category',
      severity: 'Estimated severity',
      uploadPhotos: 'Upload photos (up to 4, compressed automatically)',
      emergencyToggle: 'Mark as urgent infrastructure hazard',
      emergencyWarning: 'This platform is NOT an emergency dispatch service. For immediate danger to life, fire, live electrical shock, or severe flooding, call local emergency services (112 / 911) immediately.',
      locationHeading: 'Location & Map Pin',
      address: 'Street, landmark, or area',
      city: 'City',
      state: 'State / Region',
      pinCode: 'PIN / Postal code',
      duplicateAlert: 'An issue similar to yours has already been reported nearby. Would you like to support that existing complaint instead?',
      supportExisting: 'Support Existing Issue',
      continueNew: 'Continue Creating New',
      aiSuggestions: 'AI Assessment (Editable)',
      analyzing: 'Analyzing image and description...',
    },
    sections: {
      trendingNow: 'Trending Issues',
      recentReports: 'Recently Reported',
      nearbyIssues: 'Nearby Active Issues',
      healthIndexTitle: 'City Civic Health Index',
      healthMethodology: 'Calculated from resolution rate (30%), critical open hazards (25%), open backlog ratio (20%), average resolution speed (15%), and recurring defect rate (10%).',
      commentsHeading: 'Community Comments',
      timelineHeading: 'Official Status Timeline',
      internalNotesHeading: 'Internal Officer Notes (Restricted)',
      leaderboardTitle: 'Citizen Impact Leaderboard',
      noIssuesFound: 'No matching civic issues found.',
      searchPlaceholder: 'Search by title, street, category, or city...',
    },
    categories: {
      roads: 'Roads & Potholes',
      garbage: 'Garbage & Waste',
      streetlight: 'Streetlights',
      water: 'Water Leakage',
      drainage: 'Drainage & Sewage',
      property: 'Public Property',
      traffic: 'Traffic Infrastructure',
      trees: 'Trees & Environment',
      other: 'Other Civic Issues',
    },
    statuses: {
      Submitted: 'Submitted',
      'Under Review': 'Under Review',
      Verified: 'Verified',
      Assigned: 'Assigned',
      'Work in Progress': 'Work in Progress',
      Resolved: 'Resolved',
      Closed: 'Closed',
      Rejected: 'Rejected',
      Reopened: 'Reopened',
    },
    severities: {
      Low: 'Low',
      Medium: 'Medium',
      High: 'High',
      Critical: 'Critical',
    },
  },
  hi: {
    brandName: 'CivNora',
    nav: {
      home: 'होम',
      explore: 'शिकायतें देखें',
      report: 'समस्या दर्ज करें',
      map: 'मैप व्यू',
      trending: 'ट्रेंडिंग',
      myComplaints: 'मेरी शिकायतें',
      notifications: 'सूचनाएं',
      feedback: 'सुझाव व प्रतिक्रिया',
      profile: 'मेरी प्रोफ़ाइल',
      authority: 'अधिकारी पोर्टल',
      admin: 'सुपर एडमिन',
    },
    auth: {
      signIn: 'साइन इन करें',
      signOut: 'साइन आउट',
      continueWithGoogle: 'Google से जारी रखें',
      emailSignIn: 'ईमेल साइन इन',
      createAccount: 'खाता बनाएं',
      forgotPassword: 'पासवर्ड भूल गए?',
      email: 'ईमेल पता',
      password: 'पासवर्ड',
      fullName: 'पूरा नाम',
      signInPrompt: 'शिकायत दर्ज करने, समर्थन देने, टिप्पणी करने और स्थिति ट्रैक करने के लिए साइन इन करें।',
      emailNote: 'ईमेल/पासवर्ड लॉगिन के लिए Firebase Console में Email/Password प्रदाता सक्षम होना चाहिए। Google साइन-इन तुरंत उपलब्ध है।',
      resetSent: 'पासवर्ड रीसेट लिंक आपके ईमेल पर भेज दिया गया है।',
    },
    hero: {
      title: 'सुरक्षित और स्वच्छ शहरों के लिए पारदर्शी नागरिक रिपोर्टिंग',
      subtitle: 'फोटो और GPS लोकेशन के साथ नागरिक समस्याओं की रिपोर्ट करें। मोहल्ले की प्राथमिकताओं का समर्थन करें और समाधान को सत्यापित करें।',
      reportCta: 'समस्या दर्ज करें',
      exploreCta: 'शिकायतें देखें',
      demoBanner: 'डेमो डेटा दिखाया जा रहा है। लाइव शिकायत दर्ज करने और डेटाबेस से जुड़ने के लिए साइन इन करें।',
      loadDemoCta: 'सैंपल सिटी डेटा लोड करें',
    },
    stats: {
      totalReported: 'कुल शिकायतें',
      resolved: 'हल की गईं',
      pending: 'लंबित सक्रिय',
      critical: 'गंभीर समस्याएं',
      civicHealth: 'सिविक हेल्थ इंडेक्स',
      avgResolution: 'औसत समाधान समय',
    },
    ranking: {
      smart: 'स्मार्ट रैंकिंग',
      supported: 'सर्वाधिक समर्थित',
      newest: 'नवीनतम',
      priority: 'सर्वोच्च प्राथमिकता',
      smartScore: 'स्मार्ट स्कोर',
      whyRanked: 'रैंकिंग कारण',
      trendingLabel: 'ट्रेंडिंग',
    },
    actions: {
      support: 'समर्थन दें',
      supported: 'समर्थित',
      follow: 'फ़ॉलो करें',
      following: 'फ़ॉलो कर रहे हैं',
      comment: 'टिप्पणी',
      share: 'शेयर',
      viewDetails: 'विवरण देखें',
      submitReport: 'शिकायत सबमिट करें',
      analyzeAI: 'AI से जांचें',
      detectLocation: 'मेरी लोकेशन पहचानें',
      confirmResolved: 'समाधान की पुष्टि करें',
      reopenIssue: 'असुलझा बताएं व पुनः खोलें',
      flagSuspicious: 'रिपोर्ट फ्लैग करें',
      save: 'सहेजें',
      cancel: 'रद्द करें',
      generateInsights: 'AI विश्लेषण बनाएं',
    },
    report: {
      title: 'नागरिक समस्या दर्ज करें',
      subtitle: 'फोटो जोड़ें, नक्शे पर सही स्थान चुनें और AI सुझाव से श्रेणी व गंभीरता तय करें।',
      issueTitle: 'समस्या का शीर्षक',
      description: 'विस्तृत विवरण',
      notes: 'अतिरिक्त जानकारी (वैकल्पिक)',
      category: 'श्रेणी',
      severity: 'अनुमानित गंभीरता',
      uploadPhotos: 'फोटो अपलोड करें (अधिकतम 4)',
      emergencyToggle: 'अति आवश्यक बुनियादी ढांचा खतरा चिह्नित करें',
      emergencyWarning: 'यह आपातकालीन सेवा नहीं है। तत्काल जीवन संकट, आग या खुले बिजली के तार जैसी स्थिति में तुरंत 112 पर कॉल करें।',
      locationHeading: 'स्थान और मानचित्र पिन',
      address: 'सड़क, लैंडमार्क या क्षेत्र',
      city: 'शहर',
      state: 'राज्य',
      pinCode: 'पिन कोड',
      duplicateAlert: 'आपके पास इसी तरह की शिकायत पहले ही दर्ज है। क्या आप उस शिकायत का समर्थन करना चाहते हैं?',
      supportExisting: 'मौजूदा शिकायत का समर्थन करें',
      continueNew: 'नई शिकायत जारी रखें',
      aiSuggestions: 'AI सुझाव (संपादन योग्य)',
      analyzing: 'फोटो और विवरण का विश्लेषण हो रहा है...',
    },
    sections: {
      trendingNow: 'ट्रेंडिंग समस्याएं',
      recentReports: 'हालिया शिकायतें',
      nearbyIssues: 'नज़दीकी सक्रिय समस्याएं',
      healthIndexTitle: 'सिटी सिविक हेल्थ इंडेक्स',
      healthMethodology: 'समाधान दर (30%), गंभीर लंबित खतरे (25%), लंबित अनुपात (20%), औसत समाधान गति (15%) और पुनरावृत्ति दर (10%) पर आधारित।',
      commentsHeading: 'नागरिक टिप्पणियां',
      timelineHeading: 'आधिकारिक स्थिति टाइमलाइन',
      internalNotesHeading: 'अधिकारी आंतरिक नोट्स',
      leaderboardTitle: 'नागरिक प्रभाव लीडरबोर्ड',
      noIssuesFound: 'कोई संबंधित शिकायत नहीं मिली।',
      searchPlaceholder: 'शीर्षक, सड़क, श्रेणी या शहर से खोजें...',
    },
    categories: {
      roads: 'सड़कें और गड्ढे',
      garbage: 'कचरा और स्वच्छता',
      streetlight: 'स्ट्रीटलाइट',
      water: 'पानी का रिसाव',
      drainage: 'जल निकासी व सीवेज',
      property: 'सार्वजनिक संपत्ति',
      traffic: 'ट्रैफिक व्यवस्था',
      trees: 'पेड़ व पर्यावरण',
      other: 'अन्य नागरिक समस्याएं',
    },
    statuses: {
      Submitted: 'दर्ज की गई',
      'Under Review': 'समीक्षाधीन',
      Verified: 'सत्यापित',
      Assigned: 'सौंपी गई',
      'Work in Progress': 'कार्य प्रगति पर',
      Resolved: 'हल हो गई',
      Closed: 'बंद',
      Rejected: 'अस्वीकृत',
      Reopened: 'पुनः खोली गई',
    },
    severities: {
      Low: 'कम',
      Medium: 'मध्यम',
      High: 'उच्च',
      Critical: 'गंभीर',
    },
  },
  mr: {
    brandName: 'CivNora',
    nav: {
      home: 'मुख्यपृष्ठ',
      explore: 'तक्रारी पहा',
      report: 'समस्या नोंदवा',
      map: 'नकाशा दृश्य',
      trending: 'ट्रेंडिंग',
      myComplaints: 'माझ्या तक्रारी',
      notifications: 'सूचना',
      feedback: 'अभिप्राय',
      profile: 'माझे प्रोफाइल',
      authority: 'अधिकारी पोर्टल',
      admin: 'सुपर अ‍ॅडमिन',
    },
    auth: {
      signIn: 'साइन इन करा',
      signOut: 'साइन आउट',
      continueWithGoogle: 'Google सह सुरू ठेवा',
      emailSignIn: 'ईमेल साइन इन',
      createAccount: 'खाते तयार करा',
      forgotPassword: 'पासवर्ड विसरलात?',
      email: 'ईमेल पत्ता',
      password: 'पासवर्ड',
      fullName: 'पूर्ण नाव',
      signInPrompt: 'तक्रार नोंदवण्यासाठी, समर्थन देण्यासाठी व प्रगती पाहण्यासाठी साइन इन करा.',
      emailNote: 'ईमेल/पासवर्ड लॉगिनसाठी Firebase Console मध्ये Email/Password सुरू करावे लागेल. Google साइन-इन लगेच उपलब्ध आहे.',
      resetSent: 'पासवर्ड रीसेट लिंक तुमच्या ईमेलवर पाठवली आहे.',
    },
    hero: {
      title: 'सुरक्षित व स्वच्छ शहरांसाठी पारदर्शक नागरी तक्रार मंच',
      subtitle: 'फोटो आणि GPS लोकेशनसह नागरी समस्या नोंदवा. तुमच्या परिसरातील प्राधान्यक्रमांना पाठिंबा द्या आणि कामाची खात्री करा.',
      reportCta: 'समस्या नोंदवा',
      exploreCta: 'तक्रारी पहा',
      demoBanner: 'डेमो माहिती दाखवत आहोत. प्रत्यक्ष तक्रार नोंदवण्यासाठी कृपया साइन इन करा.',
      loadDemoCta: 'सॅम्पल सिटी डेटा लोड करा',
    },
    stats: {
      totalReported: 'एकूण तक्रारी',
      resolved: 'निवारण झालेल्या',
      pending: 'प्रलंबित सक्रिय',
      critical: 'तातडीच्या समस्या',
      civicHealth: 'नागरी आरोग्य निर्देशांक',
      avgResolution: 'सरासरी निवारण वेळ',
    },
    ranking: {
      smart: 'स्मार्ट क्रमवारी',
      supported: 'सर्वाधिक पाठिंबा',
      newest: 'नवीनतम',
      priority: 'सर्वोच्च प्राधान्य',
      smartScore: 'स्मार्ट स्कोअर',
      whyRanked: 'क्रमवारी कारण',
      trendingLabel: 'ट्रेंडिंग',
    },
    actions: {
      support: 'पाठिंबा द्या',
      supported: 'पाठिंबा दिला',
      follow: 'फॉलो करा',
      following: 'फॉलो करत आहात',
      comment: 'प्रतिक्रिया',
      share: 'शेअर',
      viewDetails: 'तपशील पहा',
      submitReport: 'तक्रार सादर करा',
      analyzeAI: 'AI द्वारे तपासा',
      detectLocation: 'माझे स्थान ओळखा',
      confirmResolved: 'निवारण झाल्याची खात्री करा',
      reopenIssue: 'पुन्हा उघडा',
      flagSuspicious: 'तक्रार फ्लॅग करा',
      save: 'जतन करा',
      cancel: 'रद्द करा',
      generateInsights: 'AI विश्लेषण तयार करा',
    },
    report: {
      title: 'नागरी समस्या नोंदवा',
      subtitle: 'फोटो जोडा, नकाशावर अचूक स्थान निवडा आणि AI मदतीने श्रेणी व तीव्रता सुचवून घ्या.',
      issueTitle: 'समस्येचे शीर्षक',
      description: 'सविस्तर वर्णन',
      notes: 'अतिरिक्त टिप (ऐच्छिक)',
      category: 'श्रेणी',
      severity: 'अंदाजित तीव्रता',
      uploadPhotos: 'फोटो अपलोड करा (कमाल 4)',
      emergencyToggle: 'तातडीचा पायाभूत धोका म्हणून चिन्हांकित करा',
      emergencyWarning: 'ही आपत्कालीन सेवा नाही. जीवितहानीचा धोका, आग किंवा उघड्या विजेच्या तारांसाठी तात्काळ 112 वर कॉल करा.',
      locationHeading: 'स्थान आणि नकाशा पिन',
      address: 'रस्ता, खूण किंवा परिसर',
      city: 'शहर',
      state: 'राज्य',
      pinCode: 'पिन कोड',
      duplicateAlert: 'जवळपास अशीच तक्रार आधीच नोंदवली आहे. तुम्हाला त्या तक्रारीला पाठिंबा द्यायचा आहे का?',
      supportExisting: 'अस्तित्वातील तक्रारीला पाठिंबा द्या',
      continueNew: 'नवीन तक्रार सुरू ठेवा',
      aiSuggestions: 'AI मूल्यांकन (बदलता येण्याजोगे)',
      analyzing: 'फोटो व वर्णनाचे विश्लेषण सुरू आहे...',
    },
    sections: {
      trendingNow: 'ट्रेंडिंग समस्या',
      recentReports: 'अलीकडील तक्रारी',
      nearbyIssues: 'जवळपासच्या सक्रिय समस्या',
      healthIndexTitle: 'शहर नागरी आरोग्य निर्देशांक',
      healthMethodology: 'निवारण दर (30%), गंभीर प्रलंबित धोके (25%), प्रलंबित प्रमाण (20%), सरासरी निवारण वेग (15%) आणि पुनरावृत्ती दर (10%) यांवर आधारित.',
      commentsHeading: 'नागरिक प्रतिक्रिया',
      timelineHeading: 'अधिकृत स्थिती कालक्रम',
      internalNotesHeading: 'अधिकारी अंतर्गत नोंदी',
      leaderboardTitle: 'नागरी योगदान क्रमवारी',
      noIssuesFound: 'कोणतीही तक्रार आढळली नाही.',
      searchPlaceholder: 'शीर्षक, रस्ता, श्रेणी किंवा शहर शोधा...',
    },
    categories: {
      roads: 'रस्ते आणि खड्डे',
      garbage: 'कचरा व स्वच्छता',
      streetlight: 'पथदिवे',
      water: 'पाणी गळती',
      drainage: 'निचरा व ड्रेनेज',
      property: 'सार्वजनिक मालमत्ता',
      traffic: 'वाहतूक व्यवस्था',
      trees: 'झाडे व पर्यावरण',
      other: 'इतर नागरी समस्या',
    },
    statuses: {
      Submitted: 'नोंदवली',
      'Under Review': 'तपासणी सुरू',
      Verified: 'पडताळलेली',
      Assigned: 'नेमली आहे',
      'Work in Progress': 'काम सुरू आहे',
      Resolved: 'सोडवली',
      Closed: 'बंद',
      Rejected: 'नाकारली',
      Reopened: 'पुन्हा उघडली',
    },
    severities: {
      Low: 'कमी',
      Medium: 'मध्यम',
      High: 'उच्च',
      Critical: 'गंभीर',
    },
  },
  es: {
    brandName: 'CivNora',
    nav: {
      home: 'Inicio',
      explore: 'Explorar',
      report: 'Reportar',
      map: 'Mapa',
      trending: 'Tendencias',
      myComplaints: 'Mis reportes',
      notifications: 'Alertas',
      feedback: 'Comentarios',
      profile: 'Perfil',
      authority: 'Autoridades',
      admin: 'Administración',
    },
    auth: {
      signIn: 'Iniciar sesión',
      signOut: 'Cerrar sesión',
      continueWithGoogle: 'Continuar con Google',
      emailSignIn: 'Correo electrónico',
      createAccount: 'Crear cuenta',
      forgotPassword: '¿Olvidaste tu contraseña?',
      email: 'Correo electrónico',
      password: 'Contraseña',
      fullName: 'Nombre completo',
      signInPrompt: 'Inicia sesión para reportar incidencias, apoyar reportes y seguir actualizaciones.',
      emailNote: 'El acceso por correo requiere activar el proveedor en Firebase Console. Google funciona al instante.',
      resetSent: 'Enlace de restablecimiento enviado a tu correo.',
    },
    hero: {
      title: 'Reporte ciudadano transparente para ciudades más limpias y seguras',
      subtitle: 'Informa problemas de infraestructura con fotos y ubicación exacta. Apoya prioridades vecinales y verifica las soluciones municipales.',
      reportCta: 'Reportar incidencia',
      exploreCta: 'Explorar reportes',
      demoBanner: 'Mostrando datos de demostración. Inicia sesión para enviar reportes reales.',
      loadDemoCta: 'Cargar datos de ejemplo',
    },
    stats: {
      totalReported: 'Total reportados',
      resolved: 'Resueltos',
      pending: 'Pendientes',
      critical: 'Críticos',
      civicHealth: 'Índice de Salud Cívica',
      avgResolution: 'Tiempo medio',
    },
    ranking: {
      smart: 'Clasificación Inteligente',
      supported: 'Más apoyados',
      newest: 'Más recientes',
      priority: 'Mayor prioridad',
      smartScore: 'Puntaje Inteligente',
      whyRanked: 'Motivo de posición',
      trendingLabel: 'Tendencia',
    },
    actions: {
      support: 'Apoyar',
      supported: 'Apoyado',
      follow: 'Seguir',
      following: 'Siguiendo',
      comment: 'Comentar',
      share: 'Compartir',
      viewDetails: 'Ver detalles',
      submitReport: 'Enviar reporte',
      analyzeAI: 'Analizar con IA',
      detectLocation: 'Detectar ubicación',
      confirmResolved: 'Confirmar solución',
      reopenIssue: 'Reabrir reporte',
      flagSuspicious: 'Reportar abuso',
      save: 'Guardar',
      cancel: 'Cancelar',
      generateInsights: 'Generar análisis IA',
    },
    report: {
      title: 'Reportar incidencia urbana',
      subtitle: 'Adjunta fotos, marca la ubicación exacta y deja que el asistente sugiera categoría y severidad.',
      issueTitle: 'Título',
      description: 'Descripción detallada',
      notes: 'Notas adicionales (opcional)',
      category: 'Categoría',
      severity: 'Severidad estimada',
      uploadPhotos: 'Subir fotos (máx. 4)',
      emergencyToggle: 'Marcar como peligro urgente',
      emergencyWarning: 'Esta plataforma NO es un servicio de emergencias. Ante riesgo vital, llama a emergencias locales (911 / 112).',
      locationHeading: 'Ubicación en el mapa',
      address: 'Calle o referencia',
      city: 'Ciudad',
      state: 'Estado / Región',
      pinCode: 'Código postal',
      duplicateAlert: 'Ya existe un reporte similar cercano. ¿Deseas apoyar ese reporte?',
      supportExisting: 'Apoyar reporte existente',
      continueNew: 'Continuar creando nuevo',
      aiSuggestions: 'Evaluación IA (editable)',
      analyzing: 'Analizando imagen y descripción...',
    },
    sections: {
      trendingNow: 'Tendencias actuales',
      recentReports: 'Reportes recientes',
      nearbyIssues: 'Cercanos activos',
      healthIndexTitle: 'Índice de Salud Cívica',
      healthMethodology: 'Basado en tasa de resolución (30%), riesgos críticos (25%), acumulación abierta (20%), velocidad media (15%) y recurrencia (10%).',
      commentsHeading: 'Comentarios ciudadanos',
      timelineHeading: 'Historial oficial',
      internalNotesHeading: 'Notas internas',
      leaderboardTitle: 'Líderes cívicos',
      noIssuesFound: 'No se encontraron reportes.',
      searchPlaceholder: 'Buscar por título, calle, categoría o ciudad...',
    },
    categories: {
      roads: 'Calles y baches',
      garbage: 'Basura y residuos',
      streetlight: 'Alumbrado público',
      water: 'Fugas de agua',
      drainage: 'Drenaje',
      property: 'Propiedad pública',
      traffic: 'Tráfico',
      trees: 'Árboles y entorno',
      other: 'Otros',
    },
    statuses: {
      Submitted: 'Enviado',
      'Under Review': 'En revisión',
      Verified: 'Verificado',
      Assigned: 'Asignado',
      'Work in Progress': 'En proceso',
      Resolved: 'Resuelto',
      Closed: 'Cerrado',
      Rejected: 'Rechazado',
      Reopened: 'Reabierto',
    },
    severities: {
      Low: 'Baja',
      Medium: 'Media',
      High: 'Alta',
      Critical: 'Crítica',
    },
  },
  fr: {
    brandName: 'CivNora',
    nav: {
      home: 'Accueil',
      explore: 'Explorer',
      report: 'Signaler',
      map: 'Carte',
      trending: 'Tendances',
      myComplaints: 'Mes signalements',
      notifications: 'Alertes',
      feedback: 'Avis & Retours',
      profile: 'Profil',
      authority: 'Autorités',
      admin: 'Super Admin',
    },
    auth: {
      signIn: 'Connexion',
      signOut: 'Déconnexion',
      continueWithGoogle: 'Continuer avec Google',
      emailSignIn: 'E-mail',
      createAccount: 'Créer un compte',
      forgotPassword: 'Mot de passe oublié ?',
      email: 'Adresse e-mail',
      password: 'Mot de passe',
      fullName: 'Nom complet',
      signInPrompt: 'Connectez-vous pour signaler, soutenir et suivre les problèmes municipaux.',
      emailNote: 'La connexion e-mail nécessite d’activer le fournisseur dans Firebase Console. Google fonctionne immédiatement.',
      resetSent: 'Lien de réinitialisation envoyé.',
    },
    hero: {
      title: 'Signalement citoyen transparent pour des villes plus propres et sûres',
      subtitle: 'Signalez les défauts d’infrastructure avec photos et GPS. Soutenez les priorités locales et vérifiez les résolutions.',
      reportCta: 'Signaler un problème',
      exploreCta: 'Explorer',
      demoBanner: 'Données de démonstration affichées. Connectez-vous pour publier de vrais signalements.',
      loadDemoCta: 'Charger des exemples',
    },
    stats: {
      totalReported: 'Total signalés',
      resolved: 'Résolus',
      pending: 'En attente',
      critical: 'Critiques',
      civicHealth: 'Indice de Santé Civique',
      avgResolution: 'Délai moyen',
    },
    ranking: {
      smart: 'Classement intelligent',
      supported: 'Plus soutenus',
      newest: 'Plus récents',
      priority: 'Priorité haute',
      smartScore: 'Score intelligent',
      whyRanked: 'Pourquoi ce rang',
      trendingLabel: 'Tendance',
    },
    actions: {
      support: 'Soutenir',
      supported: 'Soutenu',
      follow: 'Suivre',
      following: 'Suivi',
      comment: 'Commenter',
      share: 'Partager',
      viewDetails: 'Voir détails',
      submitReport: 'Envoyer',
      analyzeAI: 'Analyser avec IA',
      detectLocation: 'Localiser',
      confirmResolved: 'Confirmer résolu',
      reopenIssue: 'Rouvrir',
      flagSuspicious: 'Signaler abus',
      save: 'Enregistrer',
      cancel: 'Annuler',
      generateInsights: 'Générer analyses IA',
    },
    report: {
      title: 'Signaler un problème urbain',
      subtitle: 'Ajoutez des photos, placez le point exact et laissez l’assistant proposer catégorie et gravité.',
      issueTitle: 'Titre',
      description: 'Description détaillée',
      notes: 'Notes supplémentaires',
      category: 'Catégorie',
      severity: 'Gravité estimée',
      uploadPhotos: 'Téléverser des photos (max 4)',
      emergencyToggle: 'Danger d’infrastructure urgent',
      emergencyWarning: 'Cette plateforme n’est PAS un service d’urgence. En cas de danger immédiat, appelez le 112.',
      locationHeading: 'Localisation',
      address: 'Rue ou repère',
      city: 'Ville',
      state: 'Région',
      pinCode: 'Code postal',
      duplicateAlert: 'Un problème similaire existe déjà à proximité. Souhaitez-vous le soutenir ?',
      supportExisting: 'Soutenir l’existant',
      continueNew: 'Créer quand même',
      aiSuggestions: 'Analyse IA (modifiable)',
      analyzing: 'Analyse en cours...',
    },
    sections: {
      trendingNow: 'Tendances',
      recentReports: 'Récents',
      nearbyIssues: 'À proximité',
      healthIndexTitle: 'Indice de Santé Civique',
      healthMethodology: 'Calculé selon taux de résolution (30%), risques critiques (25%), charge ouverte (20%), rapidité (15%) et récurrence (10%).',
      commentsHeading: 'Commentaires',
      timelineHeading: 'Suivi officiel',
      internalNotesHeading: 'Notes internes',
      leaderboardTitle: 'Classement citoyen',
      noIssuesFound: 'Aucun signalement trouvé.',
      searchPlaceholder: 'Rechercher par titre, rue ou ville...',
    },
    categories: {
      roads: 'Routes & nids-de-poule',
      garbage: 'Déchets',
      streetlight: 'Éclairage public',
      water: 'Fuite d’eau',
      drainage: 'Drainage',
      property: 'Biens publics',
      traffic: 'Circulation',
      trees: 'Arbres & environnement',
      other: 'Autre',
    },
    statuses: {
      Submitted: 'Soumis',
      'Under Review': 'En cours d’examen',
      Verified: 'Vérifié',
      Assigned: 'Assigné',
      'Work in Progress': 'En travaux',
      Resolved: 'Résolu',
      Closed: 'Clôturé',
      Rejected: 'Rejeté',
      Reopened: 'Rouvert',
    },
    severities: {
      Low: 'Faible',
      Medium: 'Moyenne',
      High: 'Élevée',
      Critical: 'Critique',
    },
  },
  ta: {
    brandName: 'CivNora',
    nav: {
      home: 'முகப்பு',
      explore: 'புகார்கள்',
      report: 'புகார் அளிக்க',
      map: 'வரைபடம்',
      trending: 'பிரபலமானவை',
      myComplaints: 'என் புகார்கள்',
      notifications: 'அறிவிப்புகள்',
      feedback: 'கருத்துக்கள்',
      profile: 'சுயவிவரம்',
      authority: 'அதிகாரி தளம்',
      admin: 'நிர்வாகம்',
    },
    auth: {
      signIn: 'உள்நுழைய',
      signOut: 'வெளியேற',
      continueWithGoogle: 'Google மூலம் தொடரவும்',
      emailSignIn: 'மின்னஞ்சல்',
      createAccount: 'கணக்கு உருவாக்க',
      forgotPassword: 'கடவுச்சொல் மறந்ததா?',
      email: 'மின்னஞ்சல் முகவரி',
      password: 'கடவுச்சொல்',
      fullName: 'முழுப் பெயர்',
      signInPrompt: 'புகார் அளிக்கவும், ஆதரிக்கவும், கண்காணிக்கவும் உள்நுழையவும்.',
      emailNote: 'மின்னஞ்சல் உள்நுழைவுக்கு Firebase Console இல் இயக்க வேண்டும். Google உடனடியாக செயல்படும்.',
      resetSent: 'கடவுச்சொல் மீட்பு இணைப்பு அனுப்பப்பட்டது.',
    },
    hero: {
      title: 'பாதுகாப்பான, தூய்மையான நகரங்களுக்கான வெளிப்படையான குடிமக்கள் தளம்',
      subtitle: 'புகைப்படங்கள் மற்றும் GPS இடத்துடன் அடிப்படை வசதி பிரச்சனைகளை பதிவு செய்யுங்கள்.',
      reportCta: 'புகார் அளிக்க',
      exploreCta: 'புகார்கள் காண்க',
      demoBanner: 'மாதிரி தரவு காட்டப்படுகிறது. நேரடி புகார் அளிக்க உள்நுழையவும்.',
      loadDemoCta: 'மாதிரி நகரத் தரவை ஏற்றுக',
    },
    stats: {
      totalReported: 'மொத்த புகார்கள்',
      resolved: 'தீர்க்கப்பட்டவை',
      pending: 'நிலுவையில்',
      critical: 'அவசர பிரச்சனைகள்',
      civicHealth: 'நகர நலக் குறியீடு',
      avgResolution: 'சராசரி தீர்வு நேரம்',
    },
    ranking: {
      smart: 'ஸ்மார்ட் தரவரிசை',
      supported: 'அதிக ஆதரவு',
      newest: 'புதியவை',
      priority: 'முக்கிய முன்னுரிமை',
      smartScore: 'ஸ்மார்ட் மதிப்பெண்',
      whyRanked: 'தரவரிசை காரணம்',
      trendingLabel: 'பிரபலம்',
    },
    actions: {
      support: 'ஆதரி',
      supported: 'ஆதரிக்கப்பட்டது',
      follow: 'பின்தொடர்',
      following: 'பின்தொடர்கிறீர்கள்',
      comment: 'கருத்து',
      share: 'பகிர்',
      viewDetails: 'விவரம் காண்க',
      submitReport: 'புகார் சமர்ப்பி',
      analyzeAI: 'AI ஆய்வு',
      detectLocation: 'இடத்தைக் கண்டறி',
      confirmResolved: 'தீர்வை உறுதி செய்',
      reopenIssue: 'மீண்டும் திற',
      flagSuspicious: 'கொடியிடு',
      save: 'சேமி',
      cancel: 'ரத்து செய்',
      generateInsights: 'AI பகுப்பாய்வு',
    },
    report: {
      title: 'நகரப் பிரச்சனை பதிவு',
      subtitle: 'புகைப்படங்கள் சேர்த்து சரியான இடத்தை வரைபடத்தில் குறிக்கவும்.',
      issueTitle: 'தலைப்பு',
      description: 'விரிவான விளக்கம்',
      notes: 'கூடுதல் குறிப்பு',
      category: 'வகை',
      severity: 'தீவிரம்',
      uploadPhotos: 'புகைப்படம் பதிவேற்றவும் (அதிகபட்சம் 4)',
      emergencyToggle: 'அவசர ஆபத்து எனக் குறிக்கவும்',
      emergencyWarning: 'இது அவசர சேவை அல்ல. உயிர் ஆபத்து அல்லது தீ விபத்திற்கு உடனே 112 ஐ அழைக்கவும்.',
      locationHeading: 'இடம் & வரைபடம்',
      address: 'தெரு / அடையாளம்',
      city: 'நகரம்',
      state: 'மாநிலம்',
      pinCode: 'அஞ்சல் குறியீடு',
      duplicateAlert: 'இதே போன்ற புகார் அருகில் உள்ளது. அதனை ஆதரிக்க விரும்புகிறீர்களா?',
      supportExisting: 'உள்ளதை ஆதரி',
      continueNew: 'புதியதாக தொடர்',
      aiSuggestions: 'AI பரிந்துரை',
      analyzing: 'ஆய்வு செய்யப்படுகிறது...',
    },
    sections: {
      trendingNow: 'பிரபல பிரச்சனைகள்',
      recentReports: 'சமீபத்திய புகார்கள்',
      nearbyIssues: 'அருகிலுள்ளவை',
      healthIndexTitle: 'நகர நலக் குறியீடு',
      healthMethodology: 'தீர்வு விகிதம் (30%), தீவிர நிலுவைகள் (25%), நிலுவை விகிதம் (20%), தீர்வு வேகம் (15%), மீண்டும் நிகழும் விகிதம் (10%).',
      commentsHeading: 'கருத்துகள்',
      timelineHeading: 'நிலை வரலாறு',
      internalNotesHeading: 'உள் குறிப்புகள்',
      leaderboardTitle: 'குடிமக்கள் தரவரிசை',
      noIssuesFound: 'புகார்கள் இல்லை.',
      searchPlaceholder: 'தலைப்பு, தெரு அல்லது நகரத்தைத் தேடுங்கள்...',
    },
    categories: {
      roads: 'சாலைகள் & குழிகள்',
      garbage: 'குப்பை மேலாண்மை',
      streetlight: 'தெரு விளக்குகள்',
      water: 'நீர் கசிவு',
      drainage: 'வடிகால்',
      property: 'பொது சொத்து',
      traffic: 'போக்குவரத்து',
      trees: 'மரங்கள் & சூழல்',
      other: 'பிற',
    },
    statuses: {
      Submitted: 'சமர்ப்பிக்கப்பட்டது',
      'Under Review': 'பரிசீலனையில்',
      Verified: 'சரிபார்க்கப்பட்டது',
      Assigned: 'ஒதுக்கப்பட்டது',
      'Work in Progress': 'பணி நடைபெறுகிறது',
      Resolved: 'தீர்க்கப்பட்டது',
      Closed: 'மூடப்பட்டது',
      Rejected: 'நிராகரிக்கப்பட்டது',
      Reopened: 'மீண்டும் திறக்கப்பட்டது',
    },
    severities: {
      Low: 'குறைவு',
      Medium: 'நடுத்தரம்',
      High: 'அதிகம்',
      Critical: 'மிகத் தீவிரம்',
    },
  },
};
