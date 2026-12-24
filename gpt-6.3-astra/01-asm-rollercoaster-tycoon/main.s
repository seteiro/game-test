.include "shared.s"
.zerofill __DATA,__bss,state,512,6
.globl state
.const
dumpOpt: .asciz "--dump-frames"
smokeOpt: .asciz "--smoke"
smokeBg: .asciz "--smoke-bg"
testOpt: .asciz "--test"
audioOpt: .asciz "--dump-audio"
opener: .asciz "01-park.bmp"
dive: .asciz "02-dive.bmp"
crash: .asciz "03-crash.bmp"
build: .asciz "04-build.bmp"
station: .asciz "05-station.bmp"
quarter: .asciz "06-rotation.bmp"
half: .asciz "07-ridge.bmp"
west: .asciz "08-harbor.bmp"
lakeRun: .asciz "09-thunder.bmp"
april: .asciz "10-april.bmp"
writeMode: .asciz "wb"
// Top-down Win32 bitmap. No colour conversion needed.
bmp:
.ascii "BM"
.long 2304054,0,54,40,960,-600
.short 1,32
.long 0,2304000,3780,3780,0,0
diag: .asciz "tick %d | cells %d | closed %d | speed %d | peak %d | G x10 %d | queue %d | cash %d | crash %d | laps %d\n"
.text
.p2align 2
.globl _main
_main:
 save
 stp x27,x28,[sp,#-16]!
 mov w19,w0
 mov x20,x1
 adrL x27,_pixels
 adrL x28,state
 setv CASH,12450
 setv PRICE,5
 setv DAY,1
 setv YEAR,1
 setv AMBIENCE,1
 mov w0,#0
 bl preset
 cmp w19,#2
 b.lt Lwindow
 ldr x0,[x20,#8]
 adrL x1,smokeOpt
 bl _strcmp
 cbz w0,10f
 ldr x0,[x20,#8]
 adrL x1,smokeBg
 bl _strcmp
 cbnz w0,1f
10:
 setv SMOKE,1
 setv MUTE,1
 b Lwindow
1:
 ldr x0,[x20,#8]
 adrL x1,testOpt
 bl _strcmp
 cbz w0,Ltest
 cmp w19,#3
 b.ne Lfail
 ldr x0,[x20,#8]
 adrL x1,audioOpt
 bl _strcmp
 cbnz w0,11f
 ldr x0,[x20,#16]
 bl preview_audio
 b Lreturn
11:
 ldr x0,[x20,#8]
 adrL x1,dumpOpt
 bl _strcmp
 cbnz w0,Lfail
 ldr x0,[x20,#16]
 mov w1,#493
 bl _mkdir
 ldr x0,[x20,#16]
 bl _chdir
 cbnz w0,Lfail
 mov w0,#52
 bl simulate
 adrL x0,opener
 bl snapshot
 cbnz w0,Lfail
 mov w0,#14
 bl key
 adrL x0,quarter
 bl snapshot
 cbnz w0,Lfail
 mov w0,#14
 bl key
 adrL x0,half
 bl snapshot
 cbnz w0,Lfail
 mov w0,#14
 bl key
 adrL x0,west
 bl snapshot
 cbnz w0,Lfail
 // Return to the original camera after verifying all four orientations.
 mov w0,#14
 bl key
 mov w0,#337
 bl simulate
 setv ZOOM,1
 adrL x0,dive
 bl snapshot
 cbnz w0,Lfail
 setv ZOOM,0
 mov w19,#3400
2:
 bl tick
 ldr w0,[x28,#COIN]
 cbnz w0,3f
 subs w19,w19,#1
 b.gt 2b
3:
 mov w0,#58
 bl simulate
 ldr w0,[x28,#RELEASE]
 cbz w0,Lfail
 setv ZOOM,1
 adrL x0,station
 bl snapshot
 cbnz w0,Lfail
 mov w0,#2
 bl preset
 mov w19,#600
4:
 bl tick
 ldr w0,[x28,#AIR]
 cmp w0,#41
 b.eq 5f
 subs w19,w19,#1
 b.gt 4b
 b Lfail
5:
 adrL x0,crash
 bl snapshot
 cbnz w0,Lfail
 mov w0,#1
 bl preset
 mov w0,#360
 bl simulate
 adrL x0,lakeRun
 bl snapshot
 cbnz w0,Lfail
 mov w0,#35
 bl trim
 setv TOOL,5
 setv MX,11
 setv MY,11
 adrL x0,build
 bl snapshot
 cbnz w0,Lfail
 mov w0,#19
 bl key
 mov w0,#23
 bl key
 mov w0,#12
 bl key
 mov w19,#8
8:
 mov w0,#126
 bl key
 subs w19,w19,#1
 b.gt 8b
 mov w0,#1220
 bl simulate
 mov w0,#1
 bl announce
 adrL x0,april
 bl snapshot
 b Lreturn
Lwindow:
 bl app
 b Lreturn
Ltest:
 mov w19,#0
6:
 mov w0,w19
 bl preset
 mov w0,#6000
 bl simulate
 bl diagnose
 ldr w0,[x28,#LAPS]
 cmp w19,#2
 b.eq 7f
 cbz w0,Lfail
 add w19,w19,#1
 b 6b
7:
 ldr w0,[x28,#AIR]
 cbz w0,Lfail
 bl checks
 b Lreturn
Lfail:
 mov w0,#1
Lreturn:
 ldp x27,x28,[sp],#16
 restore
simulate:
 save
 mov w19,w0
1:
 bl tick
 subs w19,w19,#1
 b.gt 1b
 restore
snapshot:
 save
 mov x19,x0
 bl diagnose
 bl render
 mov x0,x19
 adrL x1,writeMode
 bl _fopen
 cbz x0,1f
 mov x19,x0
 adrL x0,bmp
 mov w1,#54
 mov w2,#1
 mov x3,x19
 bl _fwrite
 mov x0,x27
 movz w1,#0x2800
 movk w1,#0x23,lsl #16
 mov w2,#1
 mov x3,x19
 bl _fwrite
 mov x20,x0
 mov x0,x19
 bl _fclose
 cmp x20,#1
 b.ne 1f
 restore
1:
 mov w0,#1
 restore

.macro diagArg slot,offset
 ldr w0,[x28,#\slot]
 str x0,[sp,#\offset]
.endm
.globl diagnose
diagnose:
 enter
 sub sp,sp,#80
 diagArg TICK,0
 diagArg COUNT,8
 diagArg CLOSED,16
 diagArg SPEED,24
 diagArg PEAK,32
 diagArg FORCE,40
 diagArg QUEUE,48
 diagArg CASH,56
 diagArg AIR,64
 diagArg LAPS,72
 adrL x0,diag
 bl _printf
 add sp,sp,#80
 leave
