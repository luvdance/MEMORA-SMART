# Verify a formatted .docx in Microsoft Word (Windows, Word installed).
#
#   powershell -NoProfile -File scripts/formatter/wordCheck.ps1 <file.docx> [-Pdf]
#
# Opens the file the way a student would, updates every field (contents,
# lists, page numbers), then reports: page count, each section's page
# number format, the contents page Word built, and any heading that ends
# up as the last line of a page. With -Pdf it also saves a PDF next to it.
param(
  [Parameter(Mandatory = $true)][string]$Path,
  [switch]$Pdf
)
$ErrorActionPreference = "Stop"
$full = (Resolve-Path $Path).Path
$word = New-Object -ComObject Word.Application
$word.Visible = $false
$word.DisplayAlerts = 0
try {
  # ConfirmConversions=false, ReadOnly=true, AddToRecentFiles=false
  $doc = $word.Documents.Open($full, $false, $true, $false)
  $doc.Fields.Update() | Out-Null
  foreach ($toc in $doc.TablesOfContents) { $toc.Update() }
  $doc.Repaginate()
  $pages = $doc.ComputeStatistics(2)
  "PAGES $pages"
  $i = 0
  foreach ($s in $doc.Sections) {
    $i++
    $f = $s.Footers(1).PageNumbers
    $start = $s.Range.Characters.Item(1).Information(3)
    "SECTION $i style=$($f.NumberStyle) restart=$($f.RestartNumberingAtSection) startAt=$($f.StartingNumber) firstPage=$start titlePg=$($s.PageSetup.DifferentFirstPageHeaderFooter)"
  }
  $n = 0
  foreach ($toc in $doc.TablesOfContents) {
    $n++
    "TOC $n ----"
    ($toc.Range.Text -split "`r") | Where-Object { $_.Trim() } | Select-Object -First 40 | ForEach-Object { "  " + ($_ -replace "`t", " .... ") }
  }
  # Headings (outline levels 1-4) that are the last thing on their page.
  # Walk paragraphs with .Next(): Paragraphs.Item(k) is slow on long files.
  $stranded = 0
  $p = $doc.Paragraphs.First
  while ($p -ne $null) {
    $next = $p.Next()
    $lvl = $p.OutlineLevel
    if ($next -ne $null -and $lvl -ge 1 -and $lvl -le 4) {
      $pg = $p.Range.Information(3)
      $npg = $next.Range.Characters.Item(1).Information(3)
      if ($npg -ne $pg -and $p.Range.Text.Trim()) {
        $stranded++
        "STRANDED p$pg : $($p.Range.Text.Trim())"
      }
    }
    $p = $next
  }
  "STRANDED_TOTAL $stranded"
  if ($Pdf) {
    $out = [System.IO.Path]::ChangeExtension($full, ".pdf")
    $doc.ExportAsFixedFormat($out, 17)
    "PDF $out"
  }
  $doc.Close(0)
}
catch {
  "ERROR $($_.Exception.Message)"
}
finally {
  $word.Quit()
}
