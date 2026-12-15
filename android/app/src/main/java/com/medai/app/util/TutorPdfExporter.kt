package com.medai.app.util

import android.content.Context
import android.content.Intent
import android.graphics.Paint
import android.graphics.pdf.PdfDocument
import androidx.core.content.FileProvider
import java.io.File
import java.io.FileOutputStream

/**
 * Exports an AI Medical Tutor explanation to a cleanly formatted multi-line PDF document
 * stored under app-private filesDir/medai_exports/ and shares it via FileProvider.
 */
object TutorPdfExporter {

    fun exportAndShareExplanation(
        context: Context,
        titleArabic: String,
        question: String,
        explanationArabic: String,
        clinicalPearl: String
    ): File {
        val exportDir = File(context.filesDir, "medai_exports").apply { mkdirs() }
        val file = File(exportDir, "medai_tutor_${System.currentTimeMillis()}.pdf")

        val doc = PdfDocument()
        val pageWidth = 595
        val pageHeight = 842
        val margin = 40f
        val lineHeight = 18f

        val titlePaint = Paint().apply {
            textSize = 15f
            isFakeBoldText = true
            color = android.graphics.Color.rgb(10, 31, 68)
        }
        val bodyPaint = Paint().apply {
            textSize = 11.5f
            color = android.graphics.Color.rgb(30, 41, 59)
        }

        val lines = mutableListOf<String>()
        lines.add("MedAI - الشرح الطبي الأكاديمي")
        lines.add("العنوان: $titleArabic")
        lines.add("السؤال: $question")
        lines.add("----------------------------------------")
        explanationArabic.lines().forEach { para ->
            wrapLine(para, 68).forEach { lines.add(it) }
        }
        if (clinicalPearl.isNotBlank()) {
            lines.add("----------------------------------------")
            lines.add("نقطة امتحانية وسريرية:")
            wrapLine(clinicalPearl, 68).forEach { lines.add(it) }
        }
        lines.add("----------------------------------------")
        lines.add("تنبيه: محتوى تعليمي أكاديمي فقط ولا يُستخدم للتشخيص أو العلاج.")

        var pageNum = 1
        var pageInfo = PdfDocument.PageInfo.Builder(pageWidth, pageHeight, pageNum).create()
        var page = doc.startPage(pageInfo)
        var canvas = page.canvas
        var y = 50f

        lines.forEachIndexed { idx, line ->
            if (y > pageHeight - 50f) {
                doc.finishPage(page)
                pageNum++
                pageInfo = PdfDocument.PageInfo.Builder(pageWidth, pageHeight, pageNum).create()
                page = doc.startPage(pageInfo)
                canvas = page.canvas
                y = 50f
            }
            val paint = if (idx <= 1) titlePaint else bodyPaint
            canvas.drawText(line, margin, y, paint)
            y += lineHeight
        }
        doc.finishPage(page)

        FileOutputStream(file).use { out ->
            doc.writeTo(out)
        }
        doc.close()

        val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
        val intent = Intent(Intent.ACTION_SEND).apply {
            type = "application/pdf"
            putExtra(Intent.EXTRA_STREAM, uri)
            putExtra(Intent.EXTRA_SUBJECT, "MedAI: $titleArabic")
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(Intent.createChooser(intent, "مشاركة أو تصدير شرح PDF").apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        })
        return file
    }

    private fun wrapLine(text: String, maxChars: Int): List<String> {
        if (text.length <= maxChars) return listOf(text)
        val out = mutableListOf<String>()
        var remaining = text
        while (remaining.length > maxChars) {
            val splitAt = remaining.lastIndexOf(' ', maxChars).let { if (it <= 0) maxChars else it }
            out.add(remaining.substring(0, splitAt).trim())
            remaining = remaining.substring(splitAt).trim()
        }
        if (remaining.isNotEmpty()) out.add(remaining)
        return out
    }
}
