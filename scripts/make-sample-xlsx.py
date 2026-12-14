"""Writes src/assets/legacy-orders.xlsx: a deliberately messy "old Excel"
that the Import screen cleans up. Run: python3 scripts/make-sample-xlsx.py"""
from datetime import datetime
from pathlib import Path
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill

rows = [
    # Order #, Client, Item code, Description, Qty (pcs), Unit $, Deliver by, Stage, Manager, Comments
    ("A-2291", "Harbor Build", "HB-M10-60", "hex bolt m10x60", 1200, 0.68, datetime(2027, 1, 8), "in progress", "Daniel", "gate B"),
    ("A-2291", "Harbor Build", "NT-M10", "nut m10", 1200, 0.14, None, None, None, None),
    ("A-2291", "Harbor Build", "WS-M10", "washer", "2,400", 0.06, None, None, None, None),
    ("A-2292", "cedar and pine", "", "Wood screw 5x50 torx", 5000, 0.07, "22.12.2026", "waiting", "Mia", "repeat order"),
    ("A-2292", "cedar and pine", "", "Wood screw 6x80", "3k", 0.12, None, None, None, None),
    ("A-2293", "ALPINE ROOFING", "AN-M12-120", "wedge anchor 12/120", 300, 2.10, "2026-12-30", "packed", "Tom", "call before arrival"),
    ("A-2293", "ALPINE ROOFING", "CA-12-100", "chem anchor 300ml", 24, 14.5, None, None, None, None),
    ("A-2294", "Ironside Steel works", "HB-M12-80", "bolt m12 x 80 galv", 800, 1.15, "Jan 12", "new", "Daniel", ""),
    ("A-2294", "Ironside Steel works", "NT-M12", "nut m12 galv", 800, 0.21, None, None, None, None),
    ("A-2295", "Lakeside Joinery", "", "joist hanger 50", 150, 1.8, "15/01/2027", "new", "Mia", "new client from fair"),
    ("A-2295", "Lakeside Joinery", "", "angle bracket 90x60", 400, 0.95, None, None, None, None),
    ("A-2296", "Northwind Solar", "TR-M10-1M", "threaded rod m10", 120, 3.2, datetime(2026, 12, 19), "sent", "Tom", "two pallets"),
    ("A-2296", "Northwind Solar", "CL-25", "pipe clamp 25", 600, 0.78, None, None, None, None),
    ("A-2297", "greenfield homes", "DW-4-35", "drywall screws", 20000, 0.03, "Dec 28", "confirmed", "Daniel", ""),
    ("A-2298", "Bluewater Marine", "SS-M8-30", "socket cap m8x30 stainless A2", 900, 0.55, datetime(2026, 12, 21), "DONE", "Mia", "paid"),
    ("A-2298", "Bluewater Marine", "SS-M6-20", "socket cap m6x20 A2", 1400, 0.31, None, None, None, None),
    ("A-2299", "Summit Scaffolding", "", "Assorted bolt kit", 12, 29, "2027-01-05", "in progress", "Daniel", "urgent!!"),
    ("A-2299", "Summit Scaffolding", "", "cable ties 300", 30, 4.9, None, None, None, None),
    ("A-2300", "Oakridge cabinets", "WD-5-50", "wood screw 5x50", 8000, 0.07, "next week", "waiting", "Mia", ""),
    ("A-2301", "Keystone HVAC", "RV-4-10", "rivets 4x10 alu", 6000, 0.05, "03.01.2027", "packed", "Tom", ""),
    ("A-2301", "Keystone HVAC", "CL-25", "clamps 25mm", 250, 0.78, None, None, None, None),
    ("A-2302", "Coastal Fences", "HB-M8-40", "hex bolt m8x40", 3000, 0.42, "Jan 20", "new", "Daniel", "invoice to head office"),
    ("A-2302", "Coastal Fences", "NT-M8", "nuts m8", 3000, 0.09, None, None, None, None),
    ("A-2302", "Coastal Fences", "WS-M8", "washers m8", 3000, 0.04, None, None, None, None),
    ("A-2303", "Riverside Decking", "", "deck screws special order", 500, 0.2, "2027-01-10", "new", "Mia", "check with supplier"),
    ("A-2303", "Riverside Decking", "WD-6-80", "", 2000, 0.12, None, None, None, None),
]

wb = Workbook()
ws = wb.active
ws.title = "Orders 2026"
ws.append(["NORTHBOLT ORDERS — DO NOT SORT!!"])
ws["A1"].font = Font(bold=True, color="C00000")
ws.append([])
headers = ["Order #", "Client", "Item code", "Description", "Qty (pcs)", "Unit $", "Deliver by", "Stage", "Manager", "Comments"]
ws.append(headers)
for c in ws[3]:
    c.font = Font(bold=True)
    c.fill = PatternFill("solid", fgColor="FFF2CC")
for r in rows:
    ws.append(list(r))
for row in ws.iter_rows(min_row=4, min_col=7, max_col=7):
    for c in row:
        if isinstance(c.value, datetime):
            c.number_format = "dd/mm/yyyy"
for col, w in zip("ABCDEFGHIJ", [10, 22, 12, 30, 10, 8, 14, 12, 10, 24]):
    ws.column_dimensions[col].width = w

out = Path(__file__).resolve().parent.parent / "src" / "assets" / "legacy-orders.xlsx"
wb.save(out)
print("wrote", out)
