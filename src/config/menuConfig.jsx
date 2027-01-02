import { TbClockHour4, TbChartBar, TbClipboardList, TbAlertTriangle, TbGridDots, TbCalendarEvent, TbArrowsExchange, TbDatabase, TbUsersGroup } from 'react-icons/tb';

import { 
    HomeIcon, 
    ImportIcon, 
    BankIcon, 
    VendorIcon,
    RoleIcon, 
    RequisitionIcon, 
    ShoppingCartIcon, 
    DeliveryIcon, 
    UserTake, 
    UserIcon, 
    PartnerIcon, 
    BoxIcon, 
    CashierIcon,
    TransferIcon, 
} from '@/shared/components/icon';

import { ShoppingBagIcon } from '@/shared/components/icon/ShoppingBagIcon';

import { 
    MdOutlinePayments, 
    MdOutlineStore, 
    MdHealthAndSafety,
} from "react-icons/md";

import { SiGoogleanalytics } from "react-icons/si";

import { 
    PiCashRegister, 
    PiGitPullRequestBold, 
    PiPresentationChart, 
} from "react-icons/pi";

import { 
    LiaFileInvoiceDollarSolid, 
    LiaPeopleCarrySolid, 
} from "react-icons/lia";

import { BiPurchaseTagAlt } from "react-icons/bi";
import { FaGear, FaBinoculars } from "react-icons/fa6";
import { LuGauge, LuBookOpen, LuSiren } from "react-icons/lu";
import { FiLock } from "react-icons/fi";

import { TbCreditCardHand } from "react-icons/tb";
import { SafeBoxIcon } from '../shared/components/icon';

// Properti `group` pada item = nama submenu. Item tanpa `group` tampil langsung di bawah section.
// Urutan submenu mengikuti urutan item pertama di tiap group.
// Icon untuk header submenu; nama harus sama dengan nilai `group` pada item
export const groupIcons = {
    'Perencanaan': <TbCalendarEvent size={20}/>,
    'Setup': <FaGear size={20}/>,
    'Work Control': <LuGauge size={20}/>,
    'Kegiatan': <TbArrowsExchange size={20}/>,
    'Data Master': <TbDatabase size={20}/>,
    'User & Akses': <TbUsersGroup size={20}/>,
};

export const menuSections = [ 
    {
        sectionKey: 'procurement',
        sectionLabel: 'Procurement',
        defaultCollapsed: true,
        items: [
            { key: 'dashboard',     windowKey: 'dashboard',    path: '/dashboard',      label: 'Dashboard',     icon: <HomeIcon /> },

            { group: 'Perencanaan', key: 'procureWorkPlan', windowKey: 'procureWorkPlan', path: '/procure/work-plan',  label: 'Rencana Kerja',      icon: <TbClipboardList size={24}/> },
            { group: 'Perencanaan', key: 'procureSurvey',   windowKey: 'procureSurvey',   path: '/procure/survey',     label: 'Survey Procurement', icon: <TbClipboardList size={24}/> },

            { group: 'Kegiatan', key: 'requisition',     windowKey: 'requisition',     path: '/requisition',        label: 'Requisition',        icon: <RequisitionIcon /> },
            { group: 'Kegiatan', key: 'purchasing',     windowKey: 'purchasing',     path: '/purchasing',      label: 'Purchasing',       icon: <ShoppingCartIcon /> },
            { group: 'Kegiatan', key: 'purchasingCash', windowKey: 'purchasingCash', path: '/purchasing-cash', label: 'Cash Purchasing',  icon: <MdOutlinePayments size={24} /> },
            { group: 'Kegiatan', key: 'goodsReceipt',   windowKey: 'goodsReceipt',   path: '/goods-receipt',   label: 'Goods Receipt',    icon: <DeliveryIcon /> },
            { group: 'Kegiatan', key: 'internalUse',    windowKey: 'internalUse',    path: '/internal-use',    label: 'Internal Use',     icon: <UserTake /> },
            { group: 'Kegiatan', key: 'vendorInvoice',  windowKey: 'vendorInvoice',  path: '/vendor-invoice',  label: 'Purchase Invoice', icon: <VendorIcon /> },
            { group: 'Kegiatan', key: 'paymentVendor',  windowKey: 'paymentVendor',  path: '/payment-vendor',  label: 'Payment Vendor',   icon: <MdOutlinePayments size={24} /> },
        ]
    },
    {
        sectionKey: 'hse',
        sectionLabel: 'HSE',
        defaultCollapsed: true,
        items: [
            { key: 'hseDashboard', windowKey: 'hseDashboard', path: '/hse/dashboard', label: 'Dashboard HSE', icon: <TbChartBar size={24}/> },

            { group: 'Setup', key: 'hseRiskSetup', windowKey: 'hseRiskSetup', path: '/hse/risk-setup', label: 'Risk and Role Setup', icon: <TbGridDots size={24}/> },
            { group: 'Setup', key: 'hseManHours', windowKey: 'hseManHours', path: '/hse/man-hours', label: 'Man Hours', icon: <TbClockHour4 size={24}/> },
            { group: 'Setup', key: 'hseHira', windowKey: 'hseHira', path: '/hse/hira', label: 'HIRA', icon: <TbAlertTriangle size={24}/> },

            { group: 'Work Control', key: 'hseWorkReference', windowKey: 'hseWorkReference', path: '/hse/work-reference', label: 'Work Reference', icon: <LuBookOpen size={24}/> },
            { group: 'Work Control', key: 'hseJsa', windowKey: 'hseJsa', path: '/hse/jsa', label: 'JSA', icon: <MdHealthAndSafety size={24}/> },
            { group: 'Work Control', key: 'permitToWork', windowKey: 'permitToWork', path: '/permit', label: 'Permit to Work', icon: <FiLock size={24}/> },
            { group: 'Work Control', key: 'hseSeo', windowKey: 'hseSeo', path: '/hse/seo', label: 'SEO', icon: <FaBinoculars size={24}/> },
            { group: 'Work Control', key: 'hseIncident', windowKey: 'hseIncident', path: '/hse/incident', label: 'Incident', icon: <LuSiren size={24}/> },
        ]
    },
    {
        sectionKey: 'request',
        sectionLabel: 'Request',
        defaultCollapsed: true,
        items: [
            { key: 'request', windowKey: 'request', path: '/request', label: 'Request', icon: <TbClipboardList size={24}/> },
        ]
    },
    {
        sectionKey: 'sales',
        sectionLabel: 'Sales',
        defaultCollapsed: true,
        items: [
            { key: 'posOrder',     windowKey: 'posOrder',    path: '/pos-order',        label: 'Pos Sales',     icon: <CashierIcon size={20}/> },
            { key: 'salesOrder',     windowKey: 'salesOrder',    path: '/sales-order',        label: 'DO (Invoice Bulanan)',     icon: <ShoppingBagIcon size={24}/> },
            { key: 'shipmentCustomer',     windowKey: 'shipmentCustomer',    path: '/shipment-customer',        label: 'Shipment(Customer)',     icon: <DeliveryIcon /> },
            { key: 'salesInvoice',       windowKey: 'salesInvoice', path: '/sales-invoice',         label: 'Sales Invoice',  icon: <ImportIcon size={20}/> },    
            //{ key: 'salesImport',         windowKey: 'salesImport',         path: '/sales-import',          label: 'Invoice Import',        icon: <ImportIcon /> },
            { key: 'receiptCustomer',   windowKey: 'receiptCustomer',  path: '/receipt-customer',  label: 'Receipt Customer',  icon: <MdOutlinePayments size={24} /> },
        ]
    },
    {
        sectionKey: 'payment',
        sectionLabel: 'Payment/Receipt',
        defaultCollapsed: true,
        items: [
            //{ key: 'paymentReceipt',   windowKey: 'paymentReceipt',  path: '/payment-receipt',  label: 'Payment and Receipt',  icon: <MdOutlinePayments size={24} /> },
            { key: 'bankStatement',   windowKey: 'bankStatement',  path: '/bank-statement',  label: 'Bank/Cash Statement',  icon: <BankIcon /> },
            { key: 'bankTransfer',    windowKey: 'bankTransfer',   path: '/bank-transfer',   label: 'Bank Transfer',  icon: <TransferIcon /> },
            { key: 'cashierClosing',  windowKey: 'cashierClosing', path: '/cashier-closing', label: 'Cashier Closing',  icon: <SafeBoxIcon /> },
        ]
    },
    {
        sectionKey: 'reportpro',
        sectionLabel: 'Procurement Report',
        defaultCollapsed: true,
        items: [
            { key: 'requisition-list', windowKey: 'requisitionList', borderTop: true, path: '/requisition-list',  label: 'Requisition List',    icon: <PiGitPullRequestBold /> },
            { key: 'purchasing-list',  windowKey: 'purchasingList',  path: '/purchasing-list',   label: 'Purchasing List',     icon: <BiPurchaseTagAlt /> },
            { key: 'purchaseOrderDetail',  windowKey: 'purchaseOrderDetail',  path: '/purchase-order-detail',   label: 'Purchasing Order Detail',     icon: <BiPurchaseTagAlt /> },
            { key: 'goodsreceipt-list', windowKey: 'goodsReceiptList', path: '/goodsreceipt-list', label: 'Goods Receipt List', icon: <LiaPeopleCarrySolid /> },
            { key: 'internaluse-list', windowKey: 'internalUseList',  path: '/internaluse-list',  label: 'Internal Use List',   icon: <TbCreditCardHand /> },
            { key: 'vendorInvoiceList', windowKey: 'vendorInvoiceList',  path: '/vendorinvoice-list',  label: 'Vendor Invoice List',   icon: <MdOutlineStore /> },      
            { key: 'paymentVendorList',   windowKey: 'paymentVendorList',  path: '/payment-vendor-list',  label: 'Payment Vendor List',  icon: <MdOutlinePayments size={24} /> },
        ]
    },
    {
        sectionKey: 'reportsales',
        sectionLabel: 'Sales Report',
        defaultCollapsed: true,
        items: [
            { key: 'posOrderList', windowKey: 'posOrderList',  path: '/posorder-list',  label: 'POS Order List',   icon: <PiCashRegister /> },
            { key: 'salesOrderDetailReport', windowKey: 'salesOrderDetailReport',  path: '/salesorder-detailreport',  label: 'POS Order Detail List',   icon: <PiCashRegister /> },
            { key: 'shipmentCustomerReport', windowKey: 'shipmentCustomerReport', path: '/shipment-customer-report', label: 'Shipment (Customer) Report', icon: <LiaPeopleCarrySolid /> },
            { key: 'salesInvoiceList', windowKey: 'salesInvoiceList',  path: '/salesinvoice-list',  label: 'Sales Invoice List',   icon: <LiaFileInvoiceDollarSolid /> },
            { key: 'outstandingInvoice', windowKey: 'outstandingInvoice', path: '/outstanding-invoice', label: 'Outstanding Invoice', icon: <LiaFileInvoiceDollarSolid /> },
            { key: 'inventoryReport', windowKey: 'inventoryReport', path: '/inventory-report', label: 'Inventory Report', icon: <LiaFileInvoiceDollarSolid /> },
        ]
    },
    {
        sectionKey: 'linkreport',
        sectionLabel: 'All Report',
        defaultCollapsed: true,
        items: [
            { key: 'dashboardMenu', windowKey: 'dashboardMenu',  path: '/dashboard-menu',  label: 'Report Dashboard',   icon: <SiGoogleanalytics size={24} /> },
            { key: 'procureReport',   windowKey: 'procureReport',   path: '/procure/report',     label: 'Laporan RK',         icon: <TbClipboardList size={24}/> },
        ]
    },
    {
        sectionKey: 'financialreport',
        sectionLabel: 'Financial Report',
        defaultCollapsed: true,
        items: [
            { key: 'financialReport', windowKey: 'financialReport',  path: '/financial-report',  label: 'Financial Report',   icon: <PiPresentationChart /> },
            { key: 'generalLedger', windowKey: 'generalLedger',  path: '/general-ledger',  label: 'General Ledger',   icon: <PiPresentationChart /> },
            { key: 'statementList', windowKey: 'statementList',  path: '/statement-list',  label: 'Bank Statement',   icon: <PiPresentationChart /> },
            { key: 'procurementTrace', windowKey: 'procurementTrace',  path: '/procurement-trace',  label: 'Procurement Trace',   icon: <PiPresentationChart /> },
            { key: 'productAnalysis', windowKey: 'productAnalysis',  path: '/product-analysis',  label: 'Product Analysis',   icon: <PiPresentationChart /> },
            { key: 'trendReport', windowKey: 'trendReport',  path: '/trend-report',  label: 'Trend Report',   icon: <PiPresentationChart /> },
        ]
    },
    {
        sectionKey: 'master',
        sectionLabel: 'Master',
        defaultCollapsed: true,
        items: [
            { group: 'Data Master', key: 'businessPartner', windowKey: 'businessPartner', path: '/business-partner', label: 'Business Partner', icon: <PartnerIcon /> },
            { group: 'Data Master', key: 'product',         windowKey: 'product',         path: '/product',          label: 'Products',        icon: <BoxIcon /> },
            { group: 'Data Master', key: 'productImport',   windowKey: 'productImport',   path: '/product-import',   label: 'Products Import', icon: <ImportIcon /> },
            { group: 'User & Akses', key: 'userManagement', windowKey: 'userManagement', path: '/user-management', label: 'Manajemen User', icon: <UserIcon /> },
            { group: 'User & Akses', key: 'roleManagement', windowKey: 'roleManagement', path: '/role-management', label: 'Manajemen Role', icon: <RoleIcon /> }, 
        ]
    }
];

export function getMenuSections(sectionKeys) {
    if (!sectionKeys) return menuSections; 
    return menuSections.filter(s => sectionKeys.includes(s.sectionKey));
}