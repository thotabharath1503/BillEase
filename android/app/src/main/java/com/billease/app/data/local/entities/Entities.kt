package com.billease.app.data.local.entities

import androidx.room.Entity
import androidx.room.ForeignKey
import androidx.room.Index
import androidx.room.PrimaryKey
import com.billease.app.domain.model.*

@Entity(tableName = "shops")
data class ShopEntity(
    @PrimaryKey val shopId: String,
    val ownerId: String,
    val shopName: String,
    val ownerName: String,
    val mobile: String,
    val address: String,
    val state: String,
    val gstin: String?,
    val gstRegistrationType: GstRegistrationType,
    val upiId: String? = null,
    val language: String,
    val createdAt: Long
)

@Entity(
    tableName = "products",
    foreignKeys = [
        ForeignKey(
            entity = ShopEntity::class,
            parentColumns = ["shopId"],
            childColumns = ["shopId"],
            onDelete = ForeignKey.CASCADE
        )
    ],
    indices = [Index("shopId"), Index("barcode"), Index("category")]
)
data class ProductEntity(
    @PrimaryKey val productId: String,
    val shopId: String,
    val name: String,
    val barcode: String?,
    val category: String,
    val unit: ProductUnit,
    val sellingPricePaise: Long,
    val purchasePricePaise: Long?,
    val stockQuantityMilli: Long,
    val lowStockThresholdMilli: Long,
    val taxable: Boolean,
    val gstRateBps: Int,
    val hsnCode: String?,
    val isActive: Boolean,
    val updatedAt: Long
)

@Entity(
    tableName = "customers",
    foreignKeys = [
        ForeignKey(
            entity = ShopEntity::class,
            parentColumns = ["shopId"],
            childColumns = ["shopId"],
            onDelete = ForeignKey.CASCADE
        )
    ],
    indices = [Index("shopId"), Index("mobile")]
)
data class CustomerEntity(
    @PrimaryKey val customerId: String,
    val shopId: String,
    val name: String,
    val mobile: String,
    val address: String?,
    val whatsappConsent: Boolean,
    val notes: String?,
    val updatedAt: Long
)

@Entity(
    tableName = "bills",
    foreignKeys = [
        ForeignKey(
            entity = ShopEntity::class,
            parentColumns = ["shopId"],
            childColumns = ["shopId"],
            onDelete = ForeignKey.CASCADE
        ),
        ForeignKey(
            entity = CustomerEntity::class,
            parentColumns = ["customerId"],
            childColumns = ["customerId"],
            onDelete = ForeignKey.SET_NULL
        )
    ],
    indices = [
        Index("shopId"),
        Index("customerId"),
        Index(value = ["shopId", "financialYear", "invoiceNumber"], unique = true),
        Index("issueDate")
    ]
)
data class BillEntity(
    @PrimaryKey val billId: String,
    val shopId: String,
    val invoiceNumber: String,
    val financialYear: String,
    val issueDate: Long,
    val customerId: String?,
    val customerNameSnapshot: String?,
    val itemsSnapshotJson: String,
    val subtotalPaise: Long,
    val discountPaise: Long,
    val taxableValuePaise: Long,
    val taxPaise: Long,
    val grandTotalPaise: Long,
    val paidAmountPaise: Long,
    val balancePaise: Long,
    val paymentStatus: PaymentStatus,
    val billStatus: BillStatus,
    val cancellationReason: String? = null,
    val cancelledAt: Long? = null,
    val syncStatus: SyncStatus,
    val createdAt: Long
)

@Entity(
    tableName = "payments",
    foreignKeys = [
        ForeignKey(
            entity = BillEntity::class,
            parentColumns = ["billId"],
            childColumns = ["billId"],
            onDelete = ForeignKey.CASCADE
        )
    ],
    indices = [Index("billId"), Index("paymentDate")]
)
data class PaymentEntity(
    @PrimaryKey val paymentId: String,
    val billId: String,
    val shopId: String,
    val amountPaise: Long,
    val paymentMethod: PaymentMethod,
    val paymentDate: Long,
    val referenceNote: String? = null
)

@Entity(
    tableName = "stock_movements",
    foreignKeys = [
        ForeignKey(
            entity = ProductEntity::class,
            parentColumns = ["productId"],
            childColumns = ["productId"],
            onDelete = ForeignKey.CASCADE
        )
    ],
    indices = [Index("productId"), Index("referenceBillId"), Index("createdAt")]
)
data class StockMovementEntity(
    @PrimaryKey val movementId: String,
    val shopId: String,
    val productId: String,
    val productNameSnapshot: String,
    val movementType: StockMovementType,
    val quantityChangeMilli: Long,
    val reason: String,
    val referenceBillId: String?,
    val createdAt: Long
)

@Entity(
    tableName = "settings",
    foreignKeys = [
        ForeignKey(
            entity = ShopEntity::class,
            parentColumns = ["shopId"],
            childColumns = ["shopId"],
            onDelete = ForeignKey.CASCADE
        )
    ]
)
data class SettingsEntity(
    @PrimaryKey val shopId: String,
    val language: String,
    val receiptWidth: ReceiptWidth,
    val invoicePrefix: String,
    val receiptFooter: String,
    val taxPricingMode: TaxPricingMode,
    val printerName: String? = null,
    val printerMacAddress: String? = null
)

@Entity(
    tableName = "invoice_counters",
    primaryKeys = ["shopId", "financialYear"]
)
data class InvoiceCounterEntity(
    val shopId: String,
    val financialYear: String,
    val lastSequence: Long
)

@Entity(
    tableName = "sync_outbox",
    indices = [Index("status"), Index("createdAt")]
)
data class SyncOutboxEntity(
    @PrimaryKey val outboxId: String,
    val shopId: String,
    val entityType: String,
    val entityId: String,
    val payloadJson: String,
    val status: SyncStatus,
    val retryCount: Int = 0,
    val lastError: String? = null,
    val createdAt: Long
)
