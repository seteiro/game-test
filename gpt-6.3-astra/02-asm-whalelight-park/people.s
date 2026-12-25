// Next-hop table from the very same edges used by the pavers.
// 20 junctions, unweighted all-pairs shortest paths.
.zerofill __DATA,__bss,nextHop,400,4
.zerofill __DATA,__bss,distances,400,4
.zerofill __DATA,__bss,crowd,14336,6
.const
.p2align 2
jerseys:
 .long 0xfe4360,0x2271ca,0xff891f,0x893dcc,0xf441a8,0x23bfab,0xffcc33,0x236589
.text
.p2align 2
makeRoutes:
 A x0,distances
 A x1,nextHop
 mov w2,#0
 mov w3,#100
 mov w4,#20
1:
 strb w3,[x0,x2]
 add w2,w2,#1
 cmp w2,#400
 b.ne 1b
 mov w2,#0
2:
 strb wzr,[x0,x2]
 add w2,w2,#21
 cmp w2,#400
 b.lt 2b
 A x2,edges
 mov w3,#1
3:
 ldrb w5,[x2],#1
 ldrb w6,[x2],#1
 cmp w5,#255
 b.eq 4f
 madd w7,w5,w4,w6
 madd w8,w6,w4,w5
 strb w3,[x0,w7,uxtw]
 strb w3,[x0,w8,uxtw]
 strb w6,[x1,w7,uxtw]
 strb w5,[x1,w8,uxtw]
 b 3b
4:
 mov w2,#0
5:
 mov w3,#0
6:
 add w5,w2,w3
 ldrb w6,[x0,w5,uxtw]
 ldrb w7,[x1,w5,uxtw]
 mul w8,w2,w4
 mov w9,#0
7:
 add w10,w8,w9
 add w11,w3,w9
 ldrb w12,[x0,w10,uxtw]
 ldrb w13,[x0,w11,uxtw]
 add w12,w12,w6
 cmp w12,w13
 b.ge 8f
 strb w12,[x0,w11,uxtw]
 strb w7,[x1,w11,uxtw]
8:
 add w9,w9,#1
 cmp w9,#20
 b.lt 7b
 add w3,w3,#20
 cmp w3,#400
 b.lt 6b
 add w2,w2,#1
 cmp w2,#20
 b.lt 5b
 ret

// 64 bytes per person. x,y, node, target, fraction, activity, timer,
// visits, cash, mood timer, balloon colour, preference seed, edge,
// queue rank, completed attractions, lifetime.
.macro guestNew
 mov w0,#3
 str w0,[x19,#8]
 str wzr,[x19,#28]
 mov w0,#44
 str w0,[x19,#32]
 str wzr,[x19,#40]
 str wzr,[x19,#60]
.endm
visitors:
 enter
 get w26,TIME
 subs w26,w26,#OPENING
 b.lt 99f
 get w21,GUESTS
 cmp w21,#224
 b.ge 1f
 cmp w26,w21,lsl #1
 b.lt 1f
 A x19,crowd
 add x19,x19,x21,lsl #6
 guestNew
 add w0,w21,#1
 put w0,GUESTS
 rng w0
 str w0,[x19,#44]
 bl choose
 add w21,w21,#1
1:
 A x19,crowd
 mov w20,#0
 A x22,nodes
 add x24,x28,#QUEUES
2:
 ldr w8,[x19,#60]
 add w8,w8,#1
 str w8,[x19,#60]
 ldr w8,[x19,#36]
 cbz w8,3f
 sub w8,w8,#1
 str w8,[x19,#36]
3:
 ldr w8,[x19,#20]
 cbz w8,10f
 cmp w8,#1
 b.eq 20f
 ldr w9,[x19,#24]
 subs w9,w9,#1
 str w9,[x19,#24]
 b.gt 90f
 cmp w8,#2
 b.ne 4f
 ldr w10,[x19,#12]
 sub w10,w10,#11
 add x11,x28,#ABOARD
 ldr w12,[x11,w10,uxtw #2]
 sub w12,w12,#1
 str w12,[x11,w10,uxtw #2]
 get w8,RIDERS
 add w8,w8,#1
 put w8,RIDERS
 ldr w9,[x19,#56]
 add w9,w9,#1
 str w9,[x19,#56]
 mov w8,#48
 str w8,[x19,#36]
4:
 bl choose
 b 90f
10:
 ldr w0,[x19,#8]
 ldr w1,[x19,#48]
 add x0,x22,x0,lsl #2
 add x1,x22,x1,lsl #2
 ldrsh w2,[x0]
 ldrsh w3,[x0,#2]
 ldrsh w4,[x1]
 ldrsh w5,[x1,#2]
 sub w4,w4,w2
 sub w5,w5,w3
 ldr w6,[x19,#16]
 ldr w7,[x19,#44]
 ubfx w8,w7,#16,#2
 add w6,w6,w8
 add w6,w6,#4
 str w6,[x19,#16]
 mul w4,w6,w4
 mul w5,w6,w5
 add w2,w2,w4,asr #8
 add w3,w3,w5,asr #8
 stp w2,w3,[x19]
 cmp w6,#256
 b.lt 90f
 ldr w0,[x19,#48]
 str w0,[x19,#8]
 ldr w1,[x19,#12]
 cmp w0,w1
 b.eq 11f
 bl goEdge
 b 90f
11:
 cmp w0,#3
 b.ne 12f
 guestNew
 bl choose
 b 90f
12:
 cmp w0,#16
 b.lt 14f
 // Each kiosk costs two shells. A balloon stays until departure.
 ldr w8,[x19,#32]
 sub w8,w8,#2
 str w8,[x19,#32]
 get w8,SALES
 add w8,w8,#2
 put w8,SALES
 get w8,SNACKS
 add w8,w8,#1
 put w8,SNACKS
 ldr w8,[x19,#44]
 orr w8,w8,#1
 str w8,[x19,#40]
 mov w8,#3
 mov w9,#42
 stp w8,w9,[x19,#20]
 mov w8,#25
 str w8,[x19,#36]
 b 90f
14:
 sub w0,w0,#11
 ldr w1,[x24,w0,uxtw #2]
 add w1,w1,#1
 str w1,[x24,w0,uxtw #2]
 str w1,[x19,#52]
 mov w8,#1
 mov w9,#0
 stp w8,w9,[x19,#20]
20:
 ldr w0,[x19,#12]
 sub w0,w0,#11
 ldr w1,[x24,w0,uxtw #2]
 ldr w2,[x19,#24]
 add w2,w2,#1
 str w2,[x19,#24]
 ldr w3,[x19,#44]
 ubfx w4,w3,#12,#4
 add w4,w4,#9
 get w5,PRICE
 cmp w5,w4
 b.gt 24f
 get w6,CLOSED
 lsrv w6,w6,w0
 tbnz w6,#0,24f
 ldr w7,[x19,#32]
 cmp w7,w5
 b.lt 24f
 ubfx w4,w3,#6,#5
 add w4,w4,#15
 cmp w1,w4
 b.gt 24f
 ldr w8,[x19,#52]
 add w9,w8,w8,lsl #1
 add w9,w9,#10
 cmp w2,w9
 b.lt 90f
 add x11,x28,#ABOARD
 ldr w12,[x11,w0,uxtw #2]
 cmp w12,#16
 b.hs 90f
 add w12,w12,#1
 str w12,[x11,w0,uxtw #2]
 sub w7,w7,w5
 str w7,[x19,#32]
 get w8,SALES
 add w8,w8,w5
 put w8,SALES
 get w8,CHECKINS
 mov w9,#1
 lsl w9,w9,w0
 orr w8,w8,w9
 put w8,CHECKINS
 sub w1,w1,#1
 str w1,[x24,w0,uxtw #2]
 mov w8,#2
 ubfx w9,w3,#22,#6
 add w9,w9,#80
 stp w8,w9,[x19,#20]
 b 90f
24:
 sub w1,w1,#1
 str w1,[x24,w0,uxtw #2]
 bl choose
90:
 add x19,x19,#64
 add w20,w20,#1
 cmp w20,w21
 b.lt 2b
99: leave

choose:
 ldr w0,[x19,#8]
 ldr w2,[x19,#44]
 rng w2
 str w2,[x19,#44]
 ldr w3,[x19,#28]
 add w3,w3,#1
 str w3,[x19,#28]
 mov w1,#3
 cmp w3,#7
 b.gt 3f
 ldr w4,[x19,#32]
 cmp w4,#2
 b.lt 3f
 lsr w5,w2,#16
 get w6,PRICE
 cmp w4,w6
 b.lt 1f
 tst w5,#3
 b.eq 1f
 mov w6,#5
 udiv w7,w5,w6
 msub w1,w7,w6,w5
 add w1,w1,#11
 b 2f
1:
 ubfx w1,w5,#4,#2
 add w1,w1,#16
2:
 cmp w0,w1
 b.ne 3f
 add w1,w1,#1
 cmp w1,#20
 b.ne 3f
 mov w1,#11
3:
 str w1,[x19,#12]
 str wzr,[x19,#20]
goEdge:
 mov w2,#20
 madd w2,w0,w2,w1
 A x3,nextHop
 ldrb w2,[x3,w2,uxtw]
 str w2,[x19,#48]
 str wzr,[x19,#16]
 ret

drawCrowd:
 enter
 get w26,GUESTS
 cbz w26,9f
 A x25,crowd
 mov w24,#0
1:
 ldr w22,[x25,#20]
 cmp w22,#2
 b.eq 8f
 ldp w0,w1,[x25]
 ubfx w8,w24,#0,#4
 sub w8,w8,#8
 add w0,w0,w8
 mov w8,#13
 mul w8,w24,w8
 ubfx w8,w8,#1,#4
 sub w8,w8,#8
 add w1,w1,w8
 cmp w22,#1
 b.ne 2f
 ldr w9,[x25,#52]
 add w1,w1,w9,lsl #2
2:
 mov w2,#10
 anchor
 add w21,w21,#1
 O 1,0,4,1,0x91604b
 ldr w23,[x25,#60]
 tst w23,#8
 b.ne 3f
 R -2,-2,0,1,INK
 R 1,-2,0,1,INK
 b 4f
3:
 R -1,-2,0,1,INK
 R 2,-2,0,1,INK
 sub w20,w20,#1
4:
 R 0,-5,2,2,INK
 local 0,-5
 A x8,jerseys
 and w9,w24,#7
 ldr w5,[x8,w9,uxtw #2]
 mov w3,#2
 mov w4,#1
 bl stamp
 O 0,-9,2,2,0xffc48a
 R 0,-11,2,1,0x59324c
 tbz w24,#1,5f
 R 1,-11,3,0,MILK
 R 0,-12,2,0,CORAL
5:
 ldr w8,[x25,#36]
 cbz w8,6f
 O -1,-18,1,1,NEON
 O 1,-18,1,1,NEON
 R 0,-16,1,0,NEON
 R 0,-15,0,0,NEON
6:
 ldr w8,[x25,#40]
 cbz w8,8f
 L 2,-6,6,-17,MILK
 O 6,-20,3,4,INK
 tbnz w24,#0,7f
 O 6,-20,2,3,0xfeff6375
 b 71f
7:
 O 6,-20,2,3,0xfe79fcf2
71:
 O 5,-21,0,1,IVORY
8:
 add x25,x25,#64
 add w24,w24,#1
 cmp w24,w26
 b.lt 1b
9: leave
