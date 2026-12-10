import PendingApprovalDashboard from "./PendingApprovalDashboard";
import { getLoginInfo } from "@/shared/hooks/useLoginInfo"; // ← sesuaikan path file getLoginInfo

// Role yang boleh pakai opsi "Semua user" (isi sesuai nama role Anda)
const VIEW_ALL_ROLES = ["Admin Keuangan", "Admin Operasi"];

export default function PendingApprovalWidget() {
    const { userId, roleName } = getLoginInfo();
    if (!userId) return null;

    return (
        <PendingApprovalDashboard
            userId={userId}
            canViewAll={VIEW_ALL_ROLES.includes(roleName)}
        />
    );
}