package com.billease.app.domain.engine

import com.billease.app.domain.model.BillLineSnapshot
import com.billease.app.domain.model.DiscountType
import com.billease.app.domain.model.GstRegistrationType
import com.billease.app.domain.model.PaymentStatus
import com.billease.app.domain.model.TaxPricingMode
import java.math.BigDecimal
import java.math.RoundingMode

data class CartItemInput(
    val productId: String,
    val productName: String,
    val hsnCode: String?,
    val unitShortLabel: String,
    val quantityMilli: Long,
    val unitPricePaise: Long,
    val discountType: DiscountType = DiscountType.FIXED_PAISE,
    val discountValue: Long = 0L,
    val taxable: Boolean,
    val gstRateBps: Int
)

data class BillCalculationResult(
    val lines: List<BillLineSnapshot>,
    val subtotalPaise: Long,
    val itemDiscountTotalPaise: Long,
    val billDiscountPaise: Long,
    val totalDiscountPaise: Long,
    val taxableValuePaise: Long,
    val taxPaise: Long,
    val grandTotalPaise: Long
)

object BillingCalculator {
    private val THOUSAND = BigDecimal(1000)
    private val TEN_THOUSAND = BigDecimal(10_000)

    fun calculate(
        items: List<CartItemInput>,
        billDiscountType: DiscountType,
        billDiscountValue: Long,
        gstRegistrationType: GstRegistrationType,
        taxPricingMode: TaxPricingMode
    ): BillCalculationResult {
        if (items.isEmpty()) {
            return BillCalculationResult(emptyList(), 0, 0, 0, 0, 0, 0, 0)
        }

        val chargeGstSeparately = gstRegistrationType == GstRegistrationType.REGULAR

        data class IntermediateLine(
            val input: CartItemInput,
            val grossPaise: Long,
            val itemDiscountPaise: Long,
            val netAfterItemDiscountPaise: Long
        )

        val intermediateLines = items.map { item ->
            require(item.quantityMilli > 0) { "Quantity must be positive" }
            require(item.unitPricePaise >= 0) { "Price cannot be negative" }

            val gross = BigDecimal(item.unitPricePaise)
                .multiply(BigDecimal(item.quantityMilli))
                .divide(THOUSAND, 0, RoundingMode.HALF_UP)
                .longValueExact()

            val itemDisc = when (item.discountType) {
                DiscountType.FIXED_PAISE -> item.discountValue.coerceIn(0L, gross)
                DiscountType.PERCENT_BPS -> {
                    val bps = item.discountValue.coerceIn(0L, 10_000L)
                    BigDecimal(gross).multiply(BigDecimal(bps))
                        .divide(TEN_THOUSAND, 0, RoundingMode.HALF_UP)
                        .longValueExact()
                }
            }
            IntermediateLine(
                input = item,
                grossPaise = gross,
                itemDiscountPaise = itemDisc,
                netAfterItemDiscountPaise = (gross - itemDisc).coerceAtLeast(0L)
            )
        }

        val subtotalPaise = intermediateLines.sumOf { it.grossPaise }
        val itemDiscountTotal = intermediateLines.sumOf { it.itemDiscountPaise }
        val totalAfterItemDiscounts = intermediateLines.sumOf { it.netAfterItemDiscountPaise }

        val billDiscountPaise = when (billDiscountType) {
            DiscountType.FIXED_PAISE -> billDiscountValue.coerceIn(0L, totalAfterItemDiscounts)
            DiscountType.PERCENT_BPS -> {
                val bps = billDiscountValue.coerceIn(0L, 10_000L)
                BigDecimal(totalAfterItemDiscounts).multiply(BigDecimal(bps))
                    .divide(TEN_THOUSAND, 0, RoundingMode.HALF_UP)
                    .longValueExact()
            }
        }

        var remainingBillDiscount = billDiscountPaise
        val snapshots = intermediateLines.mapIndexed { index, line ->
            val allocatedBillDisc = if (totalAfterItemDiscounts == 0L || billDiscountPaise == 0L) {
                0L
            } else if (index == intermediateLines.lastIndex) {
                remainingBillDiscount
            } else {
                val share = BigDecimal(billDiscountPaise)
                    .multiply(BigDecimal(line.netAfterItemDiscountPaise))
                    .divide(BigDecimal(totalAfterItemDiscounts), 0, RoundingMode.HALF_UP)
                    .longValueExact()
                    .coerceAtMost(remainingBillDiscount)
                remainingBillDiscount -= share
                share
            }

            val discountedLineAmount = (line.netAfterItemDiscountPaise - allocatedBillDisc).coerceAtLeast(0L)
            val effectiveGstBps = if (chargeGstSeparately && line.input.taxable) {
                line.input.gstRateBps.coerceAtLeast(0)
            } else {
                0
            }

            val (taxableValue, taxAmount, lineTotal) = if (effectiveGstBps == 0) {
                Triple(discountedLineAmount, 0L, discountedLineAmount)
            } else if (taxPricingMode == TaxPricingMode.EXCLUSIVE) {
                val tax = BigDecimal(discountedLineAmount)
                    .multiply(BigDecimal(effectiveGstBps))
                    .divide(TEN_THOUSAND, 0, RoundingMode.HALF_UP)
                    .longValueExact()
                Triple(discountedLineAmount, tax, discountedLineAmount + tax)
            } else {
                val taxable = BigDecimal(discountedLineAmount)
                    .multiply(TEN_THOUSAND)
                    .divide(BigDecimal(10_000 + effectiveGstBps), 0, RoundingMode.HALF_UP)
                    .longValueExact()
                val tax = (discountedLineAmount - taxable).coerceAtLeast(0L)
                Triple(taxable, tax, discountedLineAmount)
            }

            BillLineSnapshot(
                productId = line.input.productId,
                productName = line.input.productName,
                hsnCode = line.input.hsnCode,
                unit = line.input.unitShortLabel,
                quantityMilli = line.input.quantityMilli,
                unitPricePaise = line.input.unitPricePaise,
                grossAmountPaise = line.grossPaise,
                discountPaise = line.itemDiscountPaise + allocatedBillDisc,
                taxableValuePaise = taxableValue,
                gstRateBps = effectiveGstBps,
                taxPaise = taxAmount,
                lineTotalPaise = lineTotal
            )
        }

        return BillCalculationResult(
            lines = snapshots,
            subtotalPaise = subtotalPaise,
            itemDiscountTotalPaise = itemDiscountTotal,
            billDiscountPaise = billDiscountPaise,
            totalDiscountPaise = itemDiscountTotal + billDiscountPaise,
            taxableValuePaise = snapshots.sumOf { it.taxableValuePaise },
            taxPaise = snapshots.sumOf { it.taxPaise },
            grandTotalPaise = snapshots.sumOf { it.lineTotalPaise }
        )
    }

    fun resolvePaymentStatus(grandTotalPaise: Long, paidAmountPaise: Long): PaymentStatus {
        return when {
            grandTotalPaise == 0L -> PaymentStatus.PAID
            paidAmountPaise >= grandTotalPaise -> PaymentStatus.PAID
            paidAmountPaise > 0L -> PaymentStatus.PARTIAL
            else -> PaymentStatus.UNPAID
        }
    }
}
