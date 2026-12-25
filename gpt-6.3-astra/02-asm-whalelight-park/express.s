// Tide Express. Uniform cubic interpolation through 24 survey points.
// The repeated endpoints enforce tangent continuity at the station.
.const
.p2align 2
survey:
 .long 222,14,30
 .long 170,-7,28, 154,-58,48, 149,-125,102, 167,-182,146
 .long 206,-211,153, 259,-205,139, 303,-167,96, 336,-117,52
 .long 346,-58,34, 329,5,50, 292,46,95, 245,53,117
 .long 211,26,115, 211,-29,91, 247,-76,55, 276,-124,31
 .long 266,-163,28, 223,-169,35, 202,-136,65, 226,-99,81
 .long 271,-68,93, 291,-16,79, 273,16,53, 222,14,30
 .long 170,-7,28, 154,-58,48
// x, y, h, transverse vector xy
.zerofill __DATA,__bss,rail,12320,5
.text
.p2align 2
makeTrack:
 enter
 A x19,survey
 A x20,rail
 mov w21,#0
1:
 and w22,w21,#15
 mov w23,#0
2:
 add x8,x19,x23
 ldr w0,[x8]
 ldr w1,[x8,#12]
 ldr w2,[x8,#24]
 ldr w3,[x8,#36]
 // p(t) = b + t/2 * ((c-a) + t * (2a-5b+4c-d + t * (d-a+3b-3c)))
 sub w4,w1,w2
 add w4,w4,w4,lsl #1
 sub w5,w3,w0
 add w4,w4,w5
 lsl w5,w0,#1
 sub w5,w5,w1
 sub w5,w5,w1,lsl #2
 add w5,w5,w2,lsl #2
 sub w5,w5,w3
 lsl w5,w5,#4
 madd w4,w4,w22,w5
 sub w5,w2,w0
 lsl w5,w5,#8
 madd w4,w4,w22,w5
 lsl w5,w1,#13
 madd w4,w4,w22,w5
 add w4,w4,#4096
 asr w4,w4,#13
 str w4,[x20,x23]
 add w23,w23,#4
 cmp w23,#12
 b.ne 2b
 add x20,x20,#32
 add w21,w21,#1
 tst w21,#15
 b.ne 1b
 add x19,x19,#12
 cmp w21,#384
 b.lt 1b
 A x19,rail
 ldr q0,[x19]
 str q0,[x20]
 mov w21,#0
3:
 add w0,w21,#4
 sub w1,w21,#4
 mov w9,#384
 sub w10,w0,#384
 cmp w0,w9
 csel w0,w0,w10,lo
 add w10,w1,#384
 cmp w1,#0
 csel w1,w1,w10,ge
 add x0,x19,x0,lsl #5
 add x1,x19,x1,lsl #5
 ldp w2,w3,[x0]
 ldp w4,w5,[x1]
 sub w2,w2,w4
 sub w3,w5,w3
 mul w6,w2,w2
 madd w6,w3,w3,w6
 scvtf s0,w6
 fsqrt s0,s0
 fmov s1,#6.0
 fdiv s1,s1,s0
 scvtf s0,w2
 scvtf s2,w3
 fmul s0,s0,s1
 fmul s2,s2,s1
 fcvtns w0,s0
 fcvtns w1,s2
 add x8,x19,x21,lsl #5
 stp w1,w0,[x8,#12]
 add w21,w21,#1
 cmp w21,#384
 b.lt 3b
 ldp w1,w0,[x19,#12]
 stp w1,w0,[x20,#12]
 // Check the vertical corridor under every potential pier against all
 // remote spans. Disable a pier if it would pass through a lower rail.
 mov w21,#0
 mov w22,#999
1:
 add x2,x19,x21,lsl #5
 ldp w3,w4,[x2]
 ldr w5,[x2,#8]
 mov w6,#0
 mov w7,#1
2:
 sub w8,w21,w6
 cmp w8,#0
 cneg w8,w8,lt
 cmp w8,#18
 b.lo 4f
 cmp w8,#366
 b.hi 4f
 add x9,x19,x6,lsl #5
 ldp w10,w11,[x9]
 sub w10,w10,w3
 sub w11,w11,w4
 mul w10,w10,w10
 madd w10,w11,w11,w10
 cmp w10,#225
 b.gt 4f
 ldr w10,[x9,#8]
 subs w10,w5,w10
 b.lt 4f
 mov w7,#0
 cmp w10,w22
 csel w22,w10,w22,lt
4:
 add w6,w6,#1
 cmp w6,#384
 b.lt 2b
 str w7,[x2,#20]
 add w21,w21,#1
 cmp w21,#384
 b.lt 1b
 A x0,headroom
 str w22,[x0]
 leave
.zerofill __DATA,__bss,headroom,4,2
.text
.p2align 2

.macro trackLine side,h,col,r
 ldp w0,w1,[x19]
 ldr w2,[x19,#8]
 ldp w3,w4,[x19,#32]
 ldr w5,[x19,#40]
 .if \side
 ldp w8,w9,[x19,#12]
 ldp w10,w11,[x19,#44]
 .if \side > 0
 add w0,w0,w8
 add w1,w1,w9
 add w3,w3,w10
 add w4,w4,w11
 .else
 sub w0,w0,w8
 sub w1,w1,w9
 sub w3,w3,w10
 sub w4,w4,w11
 .endif
 .endif
 add w2,w2,#\h
 add w5,w5,#\h
 project w0,w1,w2
 project w3,w4,w5
 .if \h == 1
 add w2,w2,#4
 add w5,w5,#4
 .endif
 I w6,\col
 mov w7,#\r
 bl stroke
.endm
express:
 enter
 get w26,TIME
 sub w26,w26,#864
 lsl w26,w26,#1
 add w26,w26,w26,lsl #1
 lsr w26,w26,#2
 mov w20,#0
 A x19,rail
1:
 cmp w20,w26
 b.ge 7f
 tst w20,#15
 b.ne 3f
 // Truss piers stop beneath the backbone.
 ldr w8,[x19,#20]
 cbz w8,3f
 ldp w21,w22,[x19]
 ldr w23,[x19,#8]
 mov w0,w21
 mov w1,w22
 mov w2,#7
 project w0,w1,w2
 mov w3,#9
 mov w4,#4
 I w5,BLUE
 bl deck
 mov w0,w21
 mov w1,w22
 mov w2,#8
 mov w3,w0
 mov w4,w1
 sub w5,w23,#5
 I w6,INK
 mov w7,#3
 bl wire
 mov w0,w21
 mov w1,w22
 mov w2,#8
 mov w3,w0
 mov w4,w1
 sub w5,w23,#5
 I w6,0x218297
 mov w7,#2
 bl wire
 mov w0,w21
 mov w1,w22
 mov w2,#8
 mov w3,w0
 mov w4,w1
 sub w5,w23,#5
 project w0,w1,w2
 project w3,w4,w5
 sub w0,w0,#1
 sub w3,w3,#1
 I w6,0x87e6cf
 mov w7,#0
 bl stroke
 mov w24,#20
2:
 cmp w24,w23
 b.ge 3f
 mov w0,w21
 mov w1,w22
 mov w2,w24
 project w0,w1,w2
 mov w3,#4
 mov w4,#1
 I w5,BLUE
 bl oval
 add w24,w24,#22
 b 2b
3:
 trackLine 0,-5,ROSE,2
 trackLine 0,-3,CORAL,1
 tst w20,#1
 b.ne 4f
 ldp w0,w1,[x19]
 ldp w8,w9,[x19,#12]
 sub w3,w0,w8
 sub w4,w1,w9
 add w0,w0,w8
 add w1,w1,w9
 ldr w2,[x19,#8]
 sub w2,w2,#1
 mov w5,w2
 I w6,0xca4239
 mov w7,#1
 bl wire
4:
 trackLine 1,0,ROSE,1
 trackLine -1,0,ROSE,1
 trackLine 1,1,0xffd278,0
 trackLine -1,1,MILK,0
 get w8,DARK
 cmp w8,#128
 b.lt 41f
 trackLine 1,2,NEON,0
 trackLine -1,2,LEMON,0
41:
 tst w20,#7
 b.ne 5f
 ldp w0,w1,[x19]
 ldp w8,w9,[x19,#12]
 add w0,w0,w8
 add w1,w1,w9
 ldr w2,[x19,#8]
 add w2,w2,#3
 project w0,w1,w2
 add w2,w2,#6
 mov w3,#1
 mov w4,#1
 I w5,LEMON
 bl oval
5:
 add x19,x19,#32
 add w20,w20,#1
 cmp w20,#384
 b.lt 1b
 get w20,TRACK
 lsr w20,w20,#8
 mov w21,#0
 A x19,rail
6:
 add x22,x19,x20,lsl #5
 cbz w21,62f
 ldp w0,w1,[x22]
 ldr w2,[x22,#8]
 add w2,w2,#5
 ldp w3,w4,[x23]
 ldr w5,[x23,#8]
 add w5,w5,#5
 I w6,INK
 mov w7,#2
 bl wire
62:
 mov x23,x22
 ldp w0,w1,[x22]
 ldr w2,[x22,#8]
 add w2,w2,#7
 mov w3,w21
 bl wagon
 subs w20,w20,#3
 b.ge 61f
 add w20,w20,#384
61:
 add w21,w21,#1
 cmp w21,#7
 b.lt 6b
7: leave
wagon:
 enter
 anchor
 add w21,w21,#3
 mov w22,w3
 O 0,4,7,3,INK
 R 0,0,8,3,INK
 R 0,0,7,2,0x27cdd0
 R 0,2,6,1,0x298ab4
 R 0,-3,7,0,IVORY
 cbnz w22,1f
 O 0,-3,8,5,HONEY
 O -3,-4,1,1,INK
 O 3,-4,1,1,INK
 R 0,0,2,0,IVORY
 b 2f
1:
 get w8,ABOARD+16
 sub w9,w22,#1
 cmp w8,w9,lsl #1
 b.le 2f
 O -3,-6,3,3,0xf5ab68
 O 3,-6,3,3,0xffdaa1
 R -3,-9,2,1,INK
 R 3,-9,2,1,CORAL
2: leave
