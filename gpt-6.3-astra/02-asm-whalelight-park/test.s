// Offline invariants. Numeric checkpoints identify the first failed group.
.const
passText: .asciz "PASS | 100%% built | guests %d | completed rides %d | purchases %d | shells %d | five docks %d/31\n"
passDetail: .asciz "PASS | 384 rail samples | height 24..127 | routes | depth | keys + clicks | four views | PCM + mute"
failText: .asciz "FAIL checkpoint %d at frame %d\n"
.text
.p2align 2
.macro expect field,value
 get w8,\field
 cmp w8,#\value
 b.ne Lbad
.endm
.macro press code
 mov w0,#\code
 bl key
.endm
.macro mouse x,y
 mov w0,#\x
 mov w1,#\y
 bl click
.endm
testPark:
 enter
 mov w26,#1
 expect TIME,0
 expect PROG,0
 expect GUESTS,0
 bl render
 // Center of the natural tidal pool, no bridge yet.
 I w8,1288320
 ldr w9,[x27,x8]
 I w10,0x159eba
 cmp w9,w10
 b.ne Lbad
 mov w26,#2
 A x0,distances
 mov w1,#400
1:
 ldrb w2,[x0],#1
 cmp w2,#20
 b.hs Lbad
 subs w1,w1,#1
 b.ne 1b
 mov w26,#3
 A x0,rail
 mov w1,#384
2:
 ldp w2,w3,[x0]
 ldr w4,[x0,#8]
 cmp w4,#20
 b.lt Lbad
 cmp w4,#165
 b.gt Lbad
 cmp w2,#120
 b.lt Lbad
 cmp w2,#370
 b.gt Lbad
 ldp w5,w6,[x0,#32]
 sub w5,w5,w2
 sub w6,w6,w3
 mul w5,w5,w5
 madd w5,w6,w6,w5
 cmp w5,#80
 b.gt Lbad
 add x0,x0,#32
 subs w1,w1,#1
 b.ne 2b
 A x1,rail
 ldp x2,x3,[x0]
 ldp x4,x5,[x1]
 cmp x2,x4
 b.ne Lbad
 cmp x3,x5
 b.ne Lbad
 A x0,headroom
 ldr w1,[x0]
 mov w26,w1
 cmp w1,#22
 b.lt Lbad
 mov w26,#4
 mov w19,#0
 mov w20,#200
 mov w21,#0
 mov w22,#0
3:
 bl tick
 add w19,w19,#1
 get w8,HEIGHT
 cmp w8,#24
 b.lt Lbad
 cmp w8,#127
 b.gt Lbad
 cmp w8,w20
 csel w20,w8,w20,lt
 cmp w8,w21
 csel w21,w8,w21,gt
 get w8,TRACK
 cmp w8,#24,lsl #12
 b.hs Lbad
 get w9,SPD
 cmp w9,#450
 b.gt Lbad
 cmp w9,w22
 csel w22,w9,w22,gt
 cmp w19,#OPENING
 b.ge 4f
 expect GUESTS,0
 get w8,PROG
 cmp w8,#100
 b.hs Lbad
 b 3b
4:
 expect PROG,100
 cmp w19,#LENGTH
 b.lt 3b
 mov w26,#5
 cmp w20,#24
 b.ne Lbad
 cmp w21,#127
 b.ne Lbad
 cmp w22,#300
 b.lt Lbad
 expect GUESTS,224
 expect CHECKINS,31
 add x0,x28,#ABOARD
 mov w1,#5
 mov w2,#0
41:
 ldr w3,[x0],#4
 cmp w3,#16
 b.hi Lbad
 add w2,w2,w3
 subs w1,w1,#1
 b.ne 41b
 get w3,RIDERS
 add w2,w2,w3
 get w3,PRICE
 mul w2,w2,w3
 get w3,SNACKS
 add w2,w2,w3,lsl #1
 get w3,SALES
 cmp w2,w3
 b.ne Lbad
 get w8,RIDERS
 cmp w8,#100
 b.lt Lbad
 get w8,SNACKS
 cmp w8,#50
 b.lt Lbad
 get w8,SALES
 cmp w8,#1000
 b.lt Lbad
 A x0,crowd
 mov w1,#224
5:
 ldp w2,w3,[x0]
 add w2,w2,#320
 cmp w2,#640
 b.hi Lbad
 add w3,w3,#400
 cmp w3,#800
 b.hi Lbad
 ldr w4,[x0,#32]
 cmp w4,#44
 b.hi Lbad
 add x0,x0,#64
 subs w1,w1,#1
 b.ne 5b
 sub sp,sp,#48
 get w0,GUESTS
 get w1,RIDERS
 get w2,SNACKS
 get w3,SALES
 get w4,CHECKINS
 stp x0,x1,[sp]
 stp x2,x3,[sp,#16]
 str x4,[sp,#32]
 mov w26,#6
 press 49
 bl tick
 get w0,TIME
 cmp w0,#LENGTH
 b.ne LbadStack
 press 49
 press 18
 press 19
 press 20
 press 21
 press 23
 get w8,CLOSED
 cmp w8,#31
 b.ne LbadStack
 get w19,TRACK
 get w20,PHASE
 bl tick
 get w8,TRACK
 cmp w8,w19
 b.ne LbadStack
 get w8,PHASE
 cmp w8,w20
 b.ne LbadStack
 mouse 150,560
 mouse 224,560
 mouse 306,560
 mouse 380,560
 mouse 476,560
 get w8,CLOSED
 cbnz w8,LbadStack
 mouse 590,560
 get w8,PRICE
 cmp w8,#7
 b.ne LbadStack
 press 27
 mouse 705,558
 get w0,BOOM
 get w1,TIME
 cmp w0,w1
 b.ne LbadStack
 mov w26,#7
 mov w19,#4
6:
 press 14
 bl render
 subs w19,w19,#1
 b.ne 6b
 get w8,TURN
 cbnz w8,LbadStack
 mov w19,#40
7:
 press 13
 press 0
 subs w19,w19,#1
 b.ne 7b
 get w8,CX
 cmp w8,#900
 b.ne LbadStack
 get w8,CY
 cmp w8,#620
 b.ne LbadStack
 mov w19,#40
8:
 press 1
 press 2
 subs w19,w19,#1
 b.ne 8b
 get w8,CX
 cmp w8,#60
 b.ne LbadStack
 get w8,CY
 cmp w8,#56
 b.ne LbadStack
 press 29
 mouse 266,156
 get w8,ZOOM
 cbz w8,LbadStack
 get w8,SEL
 cbnz w8,LbadStack
 press 3
 bl tick
 bl render
 get w8,FOLLOW
 cbz w8,LbadStack
 press 3
 press 45
 press 45
 get w8,DARK
 cbnz w8,LbadStack
 mov w26,#8
 // A nearer mark must survive a later, farther draw.
 mov w19,#12
 mov w20,#12
 mov w21,#24500
 R 0,0,2,2,ROSE
 R 0,0,1,1,BLUE,-10
 I w8,46128
 ldr w8,[x27,x8]
 I w9,ROSE
 cmp w8,w9
 b.ne LbadStack
 mov w26,#9
 press 15
 get w8,TIME
 cbnz w8,LbadStack
 press 36
 get w8,PROG
 cmp w8,#100
 b.ne LbadStack
 mov w19,#0
9:
 bl checkSynth
 cbz w0,LbadStack
 add w19,w19,#1
 cmp w19,#5
 b.lt 9b
 press 11
 get w8,NOBGM
 cbz w8,LbadStack
 bl checkSynth
 cbz w0,LbadStack
 press 46
 bl checkSynth
 cbnz w0,LbadStack
 A x0,passText
 bl _printf
 add sp,sp,#48
 A x0,passDetail
 bl _puts
 mov w0,#0
 leave
LbadStack:
 add sp,sp,#48
Lbad:
 sub sp,sp,#16
 get w8,TIME
 stp x26,x8,[sp]
 A x0,failText
 bl _printf
 add sp,sp,#16
 mov w0,#1
 leave
checkSynth:
 enter
 A x0,outSamples
 mov w1,#512
 bl synth
 A x1,outSamples
 mov w2,#512
 mov w0,#0
1:
 ldrh w3,[x1],#2
 orr w0,w0,w3
 subs w2,w2,#1
 b.ne 1b
 leave
