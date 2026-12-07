import type { LanguageCode } from '../types/domain';

const en = {
  appName: 'BillEase',
  tagline: 'Simple billing for everyday shops',
  languageName: 'English',
  switchLanguageLabel: 'తెలుగు',

  // Navigation
  navHome: 'Home',
  navBilling: 'Billing',
  navProducts: 'Products',
  navReports: 'Reports',
  navSettings: 'Settings',
  navHistory: 'Bill History',
  navCustomers: 'Customers',

  // Onboarding / Shop Setup
  welcomeTitle: 'Welcome to BillEase',
  editShopTitle: 'Edit Shop Profile',
  onboardingSubtitle:
    'Simple billing for everyday shops · Set up your Kirana or grocery store details once to begin billing offline.',
  shopNameLabel: 'Shop Name *',
  ownerNameLabel: 'Owner Name *',
  mobileLabel: 'Mobile Number *',
  stateLabel: 'State *',
  addressLabel: 'Shop Address *',
  upiIdLabel: 'Shop UPI ID (for Dynamic Bill QR)',
  upiIdPlaceholder: 'e.g., shopname@okicici or 9876543210@ybl',
  gstTypeLabel: 'GST Registration Type',
  gstinLabel: 'GSTIN (15 characters) *',
  preferredLangLabel: 'App Language / యాప్ భాష',
  receiptFooterLabel: 'Receipt Footer Message',
  saveAndOpenShop: 'Save & Open Shop Dashboard',
  updateShopProfile: 'Update Shop Profile',

  // Dashboard
  todaysSales: "Today's Sales",
  todaysBills: "Today's Bills",
  cashCollections: 'Cash Collected',
  upiCollections: 'UPI Collected',
  cardCollections: 'Card Collected',
  pendingPayments: 'Pending Balance',
  totalProducts: 'Active Products',
  lowStockProducts: 'Low Stock Items',
  recentTransactions: 'Recent Transactions',
  createNewBill: 'Create New Bill',
  addProduct: 'Add Product',
  viewSales: 'View Sales',
  viewInventory: 'View Inventory',
  emptyDashboardTitle: 'Your shop is ready for billing',
  emptyDashboardSubtitle:
    'Add your first grocery items in Products, or create a quick bill right away.',

  // Billing & Payment + UPI QR
  newBillTitle: 'Point of Sale',
  searchProductsPlaceholder: 'Search by product name or barcode...',
  cartEmpty: 'Tap any product to add it to the bill',
  subtotal: 'Subtotal',
  discount: 'Discount',
  gstTax: 'GST',
  payableAmount: 'Total Payable',
  payAndSave: 'Pay & Save Bill',
  billDiscount: 'Bill Discount',
  walkInCustomer: 'Walk-in Customer',
  clearCart: 'Clear Cart',
  recordPaymentTitle: 'Record Payment',
  totalBillLabel: 'Total Bill',
  fullCash: 'Full Cash',
  fullUpi: 'Full UPI',
  fullCard: 'Full Card',
  markUnpaid: 'Mark Unpaid',
  cashAmountLabel: 'Cash Amount (₹)',
  upiAmountLabel: 'UPI Amount (₹)',
  cardAmountLabel: 'Card Amount (₹)',
  confirmUpiReceived: 'I confirm UPI payment was received:',
  confirmCardReceived: 'I confirm Card payment succeeded:',
  upiQrTitle: 'Scan & Pay via UPI',
  upiQrHint: 'Customer scans this QR in GPay / PhonePe / Paytm — exact amount auto-fills:',
  upiMissingHint: 'Enter your Shop UPI ID to generate a dynamic amount QR code for the customer:',
  saveUpiIdBtn: 'Save UPI ID',
  amountPaidLabel: 'Amount Paid',
  remainingBalanceLabel: 'Remaining Balance',
  paymentStatusLabel: 'Payment Status',
  saveBillAndReceipt: 'Save Bill & Receipt',
  cancel: 'Cancel',

  // Products
  productsTitle: 'Products & Inventory',
  catalogTab: 'Catalog',
  stockHistory: 'Stock History',
  updateStock: 'Update Stock',
  edit: 'Edit',
  deactivate: 'Deactivate',
  reactivate: 'Reactivate',

  // Bill History
  billHistoryTitle: 'Bill History',
  billHistorySubtitle: 'All saved bills (audit trail preserved)',

  // Customers
  customersTitle: 'Customers',
  addCustomer: 'Add Customer',

  // Reports
  reportsTitle: 'Sales & Collection Reports',
  billedSales: 'Total Billed Sales',
  actualCollected: 'Actual Money Collected',
  exportCsv: 'Export CSV',
  exportPdf: 'Export PDF',
  daily: 'Daily',
  weekly: 'Weekly',
  monthly: 'Monthly',
  customRange: 'Custom Range',

  // Settings
  settingsTitle: 'Shop Settings',
  billingLangGstHeading: 'Billing, Language & GST Config',
  appLanguageLabel: 'App Language (English / తెలుగు)',
  saveChanges: 'Save Changes',

  // Counter Speed & Khata Shopkeeper Features
  holdBill: 'Hold Bill',
  heldBills: 'Held Bills',
  resumeBill: 'Resume',
  cashReceivedLabel: 'Cash Received from Customer (₹)',
  changeToReturnLabel: 'Change to Return',
  shortByLabel: 'Short by',
  pendingUdhaarTitle: 'Pending Udhaar / Credit Book',
  onlyPendingUdhaar: 'Pending Udhaar Only',
  sendWhatsappReminder: 'WhatsApp Reminder',
  estimatedProfitLabel: 'Est. Gross Profit',
  cashDrawerNetLabel: 'Counter Cash Drawer (Cash In - Refunds)',
  sendInvoiceWhatsappTitle: 'Send Bill Invoice to Customer on WhatsApp',
  sendInvoiceWhatsappBtn: 'Send Invoice on WhatsApp',
  downloadPdfAndWhatsappBtn: 'Download PDF + Open WhatsApp',
  copyInvoiceTextBtn: 'Copy Invoice Text',
  copiedTextFeedback: 'Invoice text copied to clipboard.',
  whatsappPhonePlaceholder: 'Enter 10-digit WhatsApp number',
  whatsappPhoneHint: 'Enter a 10-digit customer mobile number to enable WhatsApp invoice.',
};

const te: typeof en = {
  appName: 'BillEase',
  tagline: 'రోజువారీ దుకాణాలకు సులభమైన బిల్లింగ్',
  languageName: 'తెలుగు',
  switchLanguageLabel: 'English',

  // Navigation
  navHome: 'హోమ్',
  navBilling: 'బిల్లింగ్',
  navProducts: 'ఉత్పత్తులు',
  navReports: 'నివేదికలు',
  navSettings: 'సెట్టింగ్స్',
  navHistory: 'బిల్లుల చరిత్ర',
  navCustomers: 'కస్టమర్లు',

  // Onboarding / Shop Setup
  welcomeTitle: 'BillEase కు స్వాగతం',
  editShopTitle: 'దుకాణం వివరాలు మార్చండి',
  onboardingSubtitle:
    'రోజువారీ కిరాణా దుకాణాలకు సులభమైన బిల్లింగ్ · ఆఫ్‌లైన్ బిల్లింగ్ ప్రారంభించడానికి మీ దుకాణం వివరాలను నమోదు చేయండి.',
  shopNameLabel: 'దుకాణం పేరు *',
  ownerNameLabel: 'యజమాని పేరు *',
  mobileLabel: 'మొబైల్ నంబర్ *',
  stateLabel: 'రాష్ట్రం *',
  addressLabel: 'దుకాణం చిరునామా *',
  upiIdLabel: 'దుకాణం UPI ID (QR కోడ్ కోసం)',
  upiIdPlaceholder: 'ఉదా: shopname@okicici లేదా 9876543210@ybl',
  gstTypeLabel: 'GST రిజిస్ట్రేషన్ రకం',
  gstinLabel: 'GSTIN (15 అక్షరాలు) *',
  preferredLangLabel: 'యాప్ భాష / App Language',
  receiptFooterLabel: 'రసీదు చివరి సందేశం',
  saveAndOpenShop: 'సేవ్ చేసి డ్యాష్‌బోర్డ్ తెరవండి',
  updateShopProfile: 'దుకాణం వివరాలు అప్‌డేట్ చేయండి',

  // Dashboard
  todaysSales: 'ఈరోజు అమ్మకాలు',
  todaysBills: 'ఈరోజు బిల్లులు',
  cashCollections: 'నగదు వసూలు',
  upiCollections: 'యూపీఐ వసూలు',
  cardCollections: 'కార్డు వసూలు',
  pendingPayments: 'బాకీ మొత్తం',
  totalProducts: 'మొత్తం ఉత్పత్తులు',
  lowStockProducts: 'తక్కువ స్టాక్',
  recentTransactions: 'ఇటీవలి బిల్లులు',
  createNewBill: 'కొత్త బిల్లు',
  addProduct: 'ఉత్పత్తిని జోడించండి',
  viewSales: 'అమ్మకాలు చూడండి',
  viewInventory: 'స్టాక్ చూడండి',
  emptyDashboardTitle: 'మీ దుకాణం బిల్లింగ్‌కు సిద్ధంగా ఉంది',
  emptyDashboardSubtitle:
    'ముందుగా ఉత్పత్తులను జోడించండి లేదా కొత్త బిల్లు తయారు చేయండి.',

  // Billing & Payment + UPI QR
  newBillTitle: 'బిల్లింగ్ (POS)',
  searchProductsPlaceholder: 'ఉత్పత్తి పేరు లేదా బార్‌కోడ్‌తో వెతకండి...',
  cartEmpty: 'బిల్లులో చేర్చడానికి పైనున్న ఉత్పత్తిని నొక్కండి',
  subtotal: 'ఉప మొత్తం',
  discount: 'తగ్గింపు',
  gstTax: 'జీఎస్టీ (GST)',
  payableAmount: 'చెల్లించాల్సిన మొత్తం',
  payAndSave: 'చెల్లించి సేవ్ చేయండి',
  billDiscount: 'బిల్లు తగ్గింపు',
  walkInCustomer: 'సాధారణ కస్టమర్',
  clearCart: 'కార్ట్ ఖాళీ చేయండి',
  recordPaymentTitle: 'చెల్లింపు నమోదు చేయండి',
  totalBillLabel: 'మొత్తం బిల్లు',
  fullCash: 'పూర్తి నగదు',
  fullUpi: 'పూర్తి UPI',
  fullCard: 'పూర్తి కార్డు',
  markUnpaid: 'బాకీగా ఉంచండి',
  cashAmountLabel: 'నగదు మొత్తం (₹)',
  upiAmountLabel: 'UPI మొత్తం (₹)',
  cardAmountLabel: 'కార్డు మొత్తం (₹)',
  confirmUpiReceived: 'UPI చెల్లింపు అందిందని నిర్ధారిస్తున్నాను:',
  confirmCardReceived: 'కార్డు చెల్లింపు విజయవంతమైందని నిర్ధారిస్తున్నాను:',
  upiQrTitle: 'UPI ద్వారా స్కాన్ చేసి చెల్లించండి',
  upiQrHint:
    'కస్టమర్ GPay / PhonePe / Paytm తో స్కాన్ చేస్తే ఈ మొత్తం ఆటోమేటిక్‌గా వస్తుంది:',
  upiMissingHint:
    'కస్టమర్ స్కాన్ చేయడానికి మీ దుకాణం UPI ID ని ఇక్కడ నమోదు చేయండి:',
  saveUpiIdBtn: 'UPI ID సేవ్ చేయండి',
  amountPaidLabel: 'చెల్లించిన మొత్తం',
  remainingBalanceLabel: 'మిగిలిన బాకీ',
  paymentStatusLabel: 'చెల్లింపు స్థితి',
  saveBillAndReceipt: 'బిల్లు సేవ్ చేసి రసీదు ఇవ్వండి',
  cancel: 'రద్దు చేయండి',

  // Products
  productsTitle: 'ఉత్పత్తులు మరియు స్టాక్',
  catalogTab: 'ఉత్పత్తుల జాబితా',
  stockHistory: 'స్టాక్ చరిత్ర',
  updateStock: 'స్టాక్ మార్చండి',
  edit: 'మార్చండి',
  deactivate: 'ఆపివేయండి',
  reactivate: 'మళ్ళీ ప్రారంభించండి',

  // Bill History
  billHistoryTitle: 'బిల్లుల చరిత్ర',
  billHistorySubtitle: 'సేవ్ చేసిన బిల్లుల పూర్తి రికార్డు',

  // Customers
  customersTitle: 'కస్టమర్లు',
  addCustomer: 'కస్టమర్‌ను జోడించండి',

  // Reports
  reportsTitle: 'అమ్మకాలు & వసూళ్ల నివేదికలు',
  billedSales: 'మొత్తం బిల్లు అమ్మకాలు',
  actualCollected: 'అసలు వసూలైన నగదు',
  exportCsv: 'CSV ఎగుమతి',
  exportPdf: 'PDF ఎగుమతి',
  daily: 'రోజువారీ',
  weekly: 'వారపు',
  monthly: 'నెలవారీ',
  customRange: 'తేదీల వారీగా',

  // Settings
  settingsTitle: 'దుకాణం సెట్టింగ్స్',
  billingLangGstHeading: 'బిల్లింగ్, భాష (తెలుగు / English) & GST సెట్టింగ్స్',
  appLanguageLabel: 'యాప్ భాష (English / తెలుగు)',
  saveChanges: 'మార్పులు సేవ్ చేయండి',

  // Counter Speed & Khata Shopkeeper Features
  holdBill: 'బిల్లు హోల్డ్ చేయండి',
  heldBills: 'హోల్డ్ బిల్లులు',
  resumeBill: 'తిరిగి తెరవండి',
  cashReceivedLabel: 'కస్టమర్ ఇచ్చిన నగదు (₹)',
  changeToReturnLabel: 'తిరిగి ఇవ్వాల్సిన చిల్లర',
  shortByLabel: 'ఇంకా రావాల్సింది',
  pendingUdhaarTitle: 'మొత్తం బాకీ (ఉధార్ ఖాతా)',
  onlyPendingUdhaar: 'బాకీ ఉన్నవారే',
  sendWhatsappReminder: 'WhatsApp రిమైండర్',
  estimatedProfitLabel: 'అంచనా లాభం (Gross Profit)',
  cashDrawerNetLabel: 'కౌంటర్ క్యాష్ బాక్స్ (నగదు - రిఫండ్స్)',
  sendInvoiceWhatsappTitle: 'కస్టమర్‌కు WhatsApp లో బిల్లు పంపండి',
  sendInvoiceWhatsappBtn: 'WhatsApp లో బిల్లు పంపండి',
  downloadPdfAndWhatsappBtn: 'PDF డౌన్‌లోడ్ + WhatsApp తెరవండి',
  copyInvoiceTextBtn: 'బిల్లు టెక్స్ట్ కాపీ చేయండి',
  copiedTextFeedback: 'బిల్లు వివరాలు కాపీ చేయబడ్డాయి.',
  whatsappPhonePlaceholder: '10 అంకెల WhatsApp నంబర్ ఇవ్వండి',
  whatsappPhoneHint: 'WhatsApp లో బిల్లు పంపడానికి 10 అంకెల మొబైల్ నంబర్ నమోదు చేయండి.',
};

export function getTranslations(lang: LanguageCode) {
  return lang === 'te' ? te : en;
}
