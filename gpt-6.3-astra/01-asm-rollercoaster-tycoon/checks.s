.include "shared.s"
// Exercise the same physical key codes and map hits as the window.
.const
okMsg: .asciz "PASS controls, terrain, station, elevated tip, undo, closure, tickets, lateral-G derailment and reset"
v2Msg: .asciz "PASS projection, four rotations, pan, date, signals, dual occupancy, block spacing, balloon shop and audio mute"
badMsg: .asciz "FAIL interaction check %d\n"
.text
.p2align 2
.macro press code
 mov w0,#\code
 bl key
.endm
.macro tap px,py
 mov w0,#\px
 mov w1,#\py
 bl point
 bl click
.endm
.macro expect field,value
 ldr w0,[x28,#\field]
 cmp w0,#\value
 b.ne Lerror
.endm
.globl checks
checks:
 save
 mov w19,#1
 press 15
 expect MODE,0
 expect CLOSED,1
 press 49
 expect RUN,0
 tap 930,20
 expect RUN,1
 tap 853,20
 expect MUTE,1
 press 46
 expect MUTE,0
 press 9
 expect ZOOM,1
 tap 812,20
 expect ZOOM,0
 tap 573,19
 expect PRICE,6
 press 27
 expect PRICE,5
 mov w19,#2
 press 17
 tap 480,304
 adrL x20,map
 ldr w0,[x20,#1000]
 cmp w0,#2
 b.ne Lerror
 press 35
 tap 480,304
 ldr w0,[x20,#1000]
 cmp w0,#1
 b.ne Lerror
 press 7
 tap 480,304
 ldr w0,[x20,#1000]
 cmp w0,#3
 b.ne Lerror
 mov w19,#3
 press 8
 expect COUNT,0
 tap 216,292
 expect COUNT,1
 expect SX,4
 expect SY,15
 press 32
 press 36
 expect TH,1
 tap 264,246
 expect TH,2
 press 6
 expect TH,1
 press 6
 expect COUNT,1
 mov w19,#4
 // The first straight includes the station. The third side needs one more flat.
 mov w20,#4
1:
 press 3
 press 36
 press 36
 cmp w20,#2
 b.ne 11f
 press 36
11:
 press 37
 press 36
 subs w20,w20,#1
 b.gt 1b
 // Last corner must enter the station from the south.
 expect CLOSED,1
 mov w19,#5
 press 15
 ldr w20,[x28,#CASH]
 mov w21,#5000
3:
 bl tick
 subs w21,w21,#1
 b.gt 3b
 ldr w0,[x28,#CASH]
 cmp w0,w20
 b.ls Lerror
 mov w19,#6
 press 8
 tap 216,292
 press 11
 mov w20,#8
4:
 press 36
 subs w20,w20,#1
 b.gt 4b
 press 37
 press 36
 press 3
 press 36
 press 36
 press 15
 mov w20,#700
5:
 bl tick
 subs w20,w20,#1
 b.gt 5b
 ldr w0,[x28,#MAXLAT]
 cmp w0,#42
 b.ls Lerror
 expect AIR,150
 press 15
 expect AIR,0
 mov w19,#7
 press 18
 expect MODE,0
 expect SECOND,1
 expect SIGNAL,2
 ldr w20,[x28,#POS]
 adrL x21,samples
 ldr x22,[x21,#64]
 press 14
 expect ANGLE,1
 // The station is at (5,4) in camera coordinates after a clockwise turn.
 mov w0,#504
 mov w1,#172
 bl point
 expect MX,4
 expect MY,15
 press 14
 press 14
 press 14
 expect ANGLE,0
 ldr x0,[x21,#64]
 cmp x0,x22
 b.ne Lerror
 ldr w0,[x28,#POS]
 cmp w0,w20
 b.ne Lerror
 press 123
 expect PANX,24
 press 126
 expect PANY,12
 press 29
 expect PANX,0
 expect PANY,0
 mov w19,#8
 tap 38,173
 expect SIGNAL,0
 expect SEATS,0
 expect SEATS2,0
 tap 104,176
 expect SIGNAL,1
 mov w20,#260
7:
 bl tick
 subs w20,w20,#1
 b.ne 7b
 expect SERVED,0
 expect SEATS,0
 tap 165,181
 expect SIGNAL,2
 setv TICK,3599
 bl tick
 expect MONTH,1
 expect DAY,1
 expect YEAR,1
 mov w19,#9
 press 19
 expect MODE,1
 expect SECOND,1
 mov w20,#6000
8:
 bl tick
 ldr s0,[x28,#POS]
 ldr s1,[x28,#POS2]
 fsub s0,s0,s1
 fabs s0,s0
 fcvtzu w0,s0
 ldr w1,[x28,#COUNT]
 lsl w1,w1,#3
 sub w1,w1,w0
 cmp w0,#34
 b.lo Lerror
 cmp w1,#34
 b.lo Lerror
 adrL x0,guests
 mov w1,#PEOPLE
 mov w2,#0
 mov w3,#0
9:
 ldr w4,[x0,#12]
 cmp w4,#3
 b.ne 10f
 ldr w4,[x0,#24]
 cmp w4,#0
 cinc w2,w2,eq
 cinc w3,w3,ne
10:
 add x0,x0,#32
 subs w1,w1,#1
 b.ne 9b
 ldr w0,[x28,#SEATS]
 cmp w0,w2
 b.ne Lerror
 ldr w0,[x28,#SEATS2]
 cmp w0,w3
 b.ne Lerror
 subs w20,w20,#1
 b.ne 8b
 ldr w0,[x28,#LAPS2]
 cbz w0,Lerror
 ldr w0,[x28,#SERVED]
 cbz w0,Lerror
 ldr w0,[x28,#SOLD]
 cbz w0,Lerror
 mov w19,#10
 press 20
 expect MODE,2
 expect SECOND,0
 expect SEATS,0
 press 22
 expect SIGNAL,1
 press 4
 expect AMBIENCE,0
 press 4
 expect AMBIENCE,1
 bl audio_check
 cbnz w0,Lerror
 mov w19,#11
 setv TICK,7199
 bl calendar
 expect MONTH,1
 expect DAY,30
 setv TICK,7200
 bl calendar
 expect MONTH,2
 expect DAY,1
 setv TICK,28800
 bl calendar
 expect MONTH,0
 expect YEAR,2
 // Move to the edges of the camera limits and ensure zero restores home.
 mov w20,#19
11:
 press 124
 press 125
 subs w20,w20,#1
 b.gt 11b
 ldr w0,[x28,#PANX]
 cmn w0,#264
 b.ne Lerror
 ldr w0,[x28,#PANY]
 cmn w0,#156
 b.ne Lerror
 press 29
 expect PANX,0
 expect PANY,0
 adrL x0,okMsg
 bl _puts
 adrL x0,v2Msg
 bl _puts
 mov w0,#0
 restore
Lerror:
 sub sp,sp,#16
 str x19,[sp]
 adrL x0,badMsg
 bl _printf
 add sp,sp,#16
 mov w0,#1
 restore
