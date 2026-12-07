package com.billease.app.domain.model

import kotlinx.serialization.Serializable

enum class GstRegistrationType(val displayName: String) {
    REGULAR("Regular GST"),
    COMPOSITION("Composition Scheme"),
    UNREGISTERED("Unregistered")
}

enum class TaxPricingMode(val displayName: String) {
    EXCLUSIVE("Tax Exclusive"),
    INCLUSIVE("Tax Inclusive")
}

enum class ProductUnit(val label: String, val shortLabel: String, val allowsFraction: Boolean) {
    PIECE("Piece", "pc", false),
    PACKET("Packet", "pkt", false),
    BOX("Box", "box", false),
    KG("Kg", "kg", true),
    GRAM("Gram", "g", true),
    LITRE("Litre", "L", true),
    MILLILITRE("Millilitre", "ml", true),
    DOZEN("Dozen", "doz", true)
}

enum class DiscountType {
    FIXED_PAISE,
    PERCENT_BPS
}

enum class PaymentMethod(val label: String) {
    CASH("Cash"),
    UPI("UPI"),
    CARD("Card"),
    REFUND("Refund")
}

enum class PaymentStatus(val label: String) {
    PAID("Paid"),
    PARTIAL("Partially Paid"),
    UNPAID("Unpaid")
}

enum class BillStatus(val label: String) {
    COMPLETED("Completed"),
    CANCELLED("Cancelled")
}

enum class StockMovementType(val label: String) {
    SALE("Sale"),
    PURCHASE_RESTOCK("Purchase / Restock"),
    CUSTOMER_RETURN("Customer Return"),
    MANUAL_ADJUSTMENT("Manual Adjustment"),
    CANCELLED_SALE_REVERSAL("Cancelled Sale Reversal")
}

enum class SyncStatus {
    PENDING,
    SYNCED,
    FAILED
}

enum class ReceiptWidth(val charsPerLine: Int, val mmLabel: String) {
    MM_58(32, "58mm"),
    MM_80(48, "80mm")
}

@Serializable
data class BillLineSnapshot(
    val productId: String,
    val productName: String,
    val hsnCode: String?,
    val unit: String,
    val quantityMilli: Long,
    val unitPricePaise: Long,
    val grossAmountPaise: Long,
    val discountPaise: Long,
    val taxableValuePaise: Long,
    val gstRateBps: Int,
    val taxPaise: Long,
    val lineTotalPaise: Long
)
