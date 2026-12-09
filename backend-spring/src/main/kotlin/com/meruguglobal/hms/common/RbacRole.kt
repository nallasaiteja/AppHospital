package com.meruguglobal.hms.common

/**
 * Exact 22-role Hospital RBAC Matrix + SaaS Platform Super Admin
 * matching the production AURA HMS website (rbacMatrix.ts).
 */
enum class RbacRole(
    val displayName: String,
    val dataScope: String,
    val isMultiBranch: Boolean = false,
    val isStrictReadOnly: Boolean = false
) {
    PLATFORM_SUPER_ADMIN("Platform Super Admin", "PLATFORM", true, false),
    SUPER_ADMIN("Hospital Super Admin", "ORG", true, false),
    HOSPITAL_ADMIN("Hospital Admin", "ORG", true, false),
    BRANCH_MANAGER("Branch Manager", "BRANCH", false, true),
    MEDICAL_DIRECTOR("Medical Director", "BRANCH", false, false),
    DEPARTMENT_HEAD("Department Head", "DEPT", false, false),
    DOCTOR("Doctor", "ASSIGNED_PAT", false, false),
    NURSE("Nurse", "ASSIGNED_WARD", false, false),
    RECEPTIONIST("Receptionist", "BRANCH", false, false),
    PHARMACIST("Pharmacist", "BRANCH", false, false),
    LAB_TECHNICIAN("Lab Technician", "BRANCH", false, false),
    RADIOLOGY_TECHNICIAN("Radiology Technician", "BRANCH", false, false),
    INVENTORY_MANAGER("Inventory Manager", "BRANCH", false, false),
    PROCUREMENT_OFFICER("Procurement Officer", "BRANCH", false, false),
    BILLING_EXECUTIVE("Billing Executive", "BRANCH", false, false),
    CASHIER("Cashier", "BRANCH", false, false),
    INSURANCE_COORDINATOR("Insurance & PM-JAY Coordinator", "BRANCH", false, false),
    ACCOUNTANT("Accountant", "BRANCH", false, false),
    FINANCE_MANAGER("Finance Manager", "BRANCH", false, false),
    INVESTMENT_MANAGER("Investment Manager", "ORG", true, false),
    HR_MANAGER("HR & Payroll Manager", "BRANCH", false, false),
    AUDITOR("Compliance Auditor", "ORG", true, true),
    PATIENT("Patient", "OWN", false, false);
}
