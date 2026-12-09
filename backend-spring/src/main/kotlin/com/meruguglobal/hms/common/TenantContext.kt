package com.meruguglobal.hms.common

import jakarta.persistence.EntityManager
import org.springframework.stereotype.Component
import java.util.UUID

data class TenantContextData(
    val userId: UUID,
    val hospitalId: UUID?,
    val branchId: UUID?,
    val role: RbacRole,
    val isPlatformAdmin: Boolean
)

object TenantContextHolder {
    private val context = ThreadLocal<TenantContextData?>()

    fun set(data: TenantContextData) = context.set(data)
    fun get(): TenantContextData? = context.get()
    fun clear() = context.remove()
}

/**
 * Applies PostgreSQL transaction-local RLS session variables so the database
 * itself blocks cross-hospital reads/writes even if a query forgets a WHERE clause.
 */
@Component
class PostgresRlsEnforcer(private val entityManager: EntityManager) {
    fun applyCurrentContext() {
        val ctx = TenantContextHolder.get() ?: return
        entityManager.createNativeQuery("SELECT set_config('app.current_user_id', :uid, true)")
            .setParameter("uid", ctx.userId.toString())
            .singleResult
        entityManager.createNativeQuery("SELECT set_config('app.is_platform_admin', :isAdmin, true)")
            .setParameter("isAdmin", ctx.isPlatformAdmin.toString())
            .singleResult
        if (ctx.hospitalId != null) {
            entityManager.createNativeQuery("SELECT set_config('app.current_hospital_id', :hid, true)")
                .setParameter("hid", ctx.hospitalId.toString())
                .singleResult
        }
    }
}
