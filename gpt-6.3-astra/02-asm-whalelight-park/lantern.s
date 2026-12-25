// Sailboats and little white gulls over the reef.
marine:
 enter
 get w26,TIME
 lsr w25,w26,#1
 sine w0,w25,110
 sub w0,w0,#294
 mov w1,#-470
 mov w2,#-16
 bl sail
 sine w0,w25,76,552
 add w0,w0,#335
 mov w1,#403
 mov w2,#-16
 bl sail
 mov w0,#-441
 sine w1,w25,90
 add w1,w1,#285
 mov w2,#-16
 bl sail
 mov w24,#0
1:
 add w25,w26,w24,lsl #5
 lsr w25,w25,#1
 sine w0,w25,382
 sine w1,w25,355,256
 mov w2,#92
 mov w3,#6
 madd w2,w24,w3,w2
 anchor
 mov w22,#0
2:
 add w23,w26,w22
 tst w23,#8
 b.eq 3f
 L -5,-2,0,1,MILK
 L 0,1,5,-2,MILK
 b 4f
3:
 L -5,1,-2,-1,MILK
 L 5,1,2,-1,MILK
 L -2,-1,0,1,MILK
 L 2,-1,0,1,MILK
4:
 add w19,w19,#16
 add w20,w20,#6
 add w22,w22,#5
 cmp w22,#15
 b.lt 2b
 add w24,w24,#1
 cmp w24,#2
 b.lt 1b
 leave
sail:
 enter
 anchor
 get w8,TIME
 tst w8,#32
 b.eq 1f
 sub w20,w20,#1
1:
 O 0,3,25,3,0x115c86
 R -8,4,20,0,FOAM
 R 6,6,9,0,FOAM
 O 0,-1,19,5,INK
 R 0,-3,19,1,MILK
 R 0,0,16,1,CORAL
 R -2,-20,1,17,INK
 L 0,-32,15,-8,MILK,1
 L 0,-32,0,-8,MILK,1
 L 1,-9,14,-9,MILK,1
 L 1,-27,10,-11,MILK,1
 L 1,-22,7,-11,MILK,2
 R 2,-14,2,4,MILK
 L -5,-29,-15,-8,HONEY,1
 L -5,-26,-5,-8,SUNSET,1
 L -6,-21,-11,-9,HONEY,2
 R -8,-10,4,2,HONEY
 R 2,-36,4,1,CORAL
 leave

extras:
 enter
 get w26,TIME
 cmp w26,#330
 b.lt 8f
 // Jets rise from four stone shells in the inland pool.
 mov w24,#0
1:
 sine w19,w24,56,128
 sine w20,w24,58,384
 add w20,w20,#10
 D 8,13,BLUE
 D 10,10,FOAM
 D 11,7,0x2abad1
 mov w23,#0
2:
 add w22,w26,w23,lsl #2
 and w22,w22,#31
 mov w8,#32
 sub w8,w8,w22
 mul w8,w8,w22
 lsr w8,w8,#3
 add w2,w8,#11
 sub w0,w19,#10
 add w0,w0,w22
 mov w1,w20
 project w0,w1,w2
 mov w3,#1
 mov w4,#2
 I w5,ICE
 bl oval
 add w23,w23,#1
 cmp w23,#8
 b.ne 2b
 add w24,w24,#256
 cmp w24,#1024
 b.ne 1b
 // Garden lanterns around the lawn, with matching flower beds.
 mov w24,#0
 A x25,foliage
3:
 ldrsh w19,[x25],#2
 ldrsh w20,[x25],#2
 cbz w19,8f
 add w24,w24,#2
 cmp w24,#106
 b.ge 8f
 add w8,w24,#330
 cmp w8,w26
 b.gt 8f
 add w19,w19,#11
 add w20,w20,#13
 D 4,9,0x298456
 mov w0,w19
 mov w1,w20
 mov w2,#5
 anchor
 O -4,-2,3,2,0xf95457
 O 1,0,3,2,0xff9e40
 O 5,-3,2,2,MILK
 O -5,-3,1,1,LEMON
 O 3,-4,1,0,LEMON
 b 3b
8: leave

spectacle:
 enter
 get w26,TIME
 get w8,BOOM
 sub w0,w26,w8
 cmp w0,#96
 b.hs 1f
 mov w1,#480
 mov w2,#112
 I w3,NEON
 bl burst
1:
 get w8,DARK
 cmp w8,#168
 b.lt 9f
 and w0,w26,#127
 mov w1,#116
 mov w2,#113
 I w3,LEMON
 bl burst
 add w0,w26,#64
 and w0,w0,#127
 mov w1,#822
 mov w2,#128
 I w3,NEON
 bl burst
 add w0,w26,#32
 and w0,w0,#127
 mov w1,#389
 mov w2,#96
 I w3,ICE
 bl burst
 add w0,w26,#91
 and w0,w0,#127
 mov w1,#619
 mov w2,#118
 I w3,LEMON
 bl burst
 // A migrating sky whale swims once each night.
 cmp w26,#2400
 b.ge 2f
 add w26,w26,#2500
2:
 sub w0,w26,#2400
 mov w1,#500
 udiv w2,w0,w1
 msub w0,w2,w1,w0
 add w19,w0,w0,lsl #1
 sub w19,w19,#156
 lsl w8,w26,#1
 sine w20,w8,22
 add w20,w20,#114
 mov w21,#13200
 bl skyWhale
9: leave

// Ballistic sparks. Each streak spans the preceding four ticks.
burst:
 enter
 mov w23,w0
 mov w19,w1
 mov w20,w2
 mov w21,#12000
 mov w22,w3
 cmp w23,#96
 b.hs 9f
 cmp w23,#12
 b.ge 1f
 mov w8,#12
 sub w8,w8,w23
 add w20,w20,w8,lsl #3
 L 0,0,0,16,LEMON
 O 0,0,2,2,IVORY
 b 9f
1:
 sub w23,w23,#12
 mov w24,#0
2:
 mov w8,#18
 add w8,w8,w23
 mov w9,#122
 mul w9,w9,w23
 udiv w25,w9,w8
 tbz w24,#5,3f
 sub w25,w25,w25,lsr #2
3:
 mul w26,w23,w23
 add w26,w20,w26,lsr #7
 sinr w0,w24,w25
 sinr w1,w24,w25,256
 add w0,w0,w19
 add w1,w1,w26
 mov w2,w21
 sub w25,w25,#14
 sinr w3,w24,w25
 sinr w4,w24,w25,256
 add w3,w3,w19
 add w4,w4,w26
 sub w4,w4,w23,lsr #4
 mov w5,w21
 mov w6,w22
 I w8,IVORY
 tst w24,#96
 csel w6,w6,w8,ne
 mov w7,#0
 cmp w23,#60
 b.lt 4f
 add w8,w23,w24,lsr #5
 tst w8,#3
 b.ne 5f
4:
 bl stroke
 cmp w23,#54
 b.gt 5f
 add w25,w25,#15
 sinr w0,w24,w25
 sinr w1,w24,w25,256
 add w0,w0,w19
 add w1,w1,w26
 mov w2,w21
 mov w3,#1
 mov w4,#1
 mov w5,w22
 bl oval
5:
 add w24,w24,#32
 cmp w24,#1024
 b.lt 2b
9: leave

skyWhale:
 enter
 get w22,TIME
 mov w23,#0
1:
 add w8,w22,w23,lsl #1
 sine w9,w8,14
 sub w0,w19,w23
 sub w0,w0,#36
 add w1,w20,w9
 mov w2,w21
 mov w3,#1
 mov w4,#1
 I w5,LEMON
 bl oval
 add w23,w23,#13
 cmp w23,#220
 b.lt 1b
 lsl w8,w22,#3
 sine w9,w8,8
 mov w24,w9
 add w20,w20,w24
 O -75,-15,14,7,0xfe529acc
 L -62,-4,-84,-18,0xfe529acc,4
 L -62,-3,-80,7,0xfe608dde,4
 L -62,-4,-83,-20,ICE,1
 L -64,0,-80,9,ICE,1
 L -39,4,-62,-4,0xfe4c8be1,6
 sub w20,w20,w24
 O -23,0,36,14,0xfe4b81c5
 O 6,0,48,23,ICE
 O 16,0,46,24,ICE
 O 15,-1,46,23,0xfe4487d8
 O 22,10,36,13,0xfea2e5ff
 O 9,-4,43,20,0xfe427cd3
 O 20,-12,31,11,0xfe56abe5
 O 5,-15,22,5,0xfe6cc9ed
 O 47,3,5,5,INK
 O 46,1,2,2,IVORY
 O 46,10,4,1,NEON
 L 54,10,59,8,INK
 L -5,10,-24,21,0xfe386ec4,5
 L -14,20,-28,24,ICE,1
 O 23,-15,2,2,IVORY
 O 13,-18,1,1,IVORY
 O -11,-10,1,1,LEMON
 L 2,-23,-5,-34,ICE,1
 L 2,-23,10,-36,ICE,1
 O -8,-33,4,2,ICE
 O 14,-36,4,2,IVORY
 O -12,-30,1,2,IVORY
 O 20,-33,1,1,IVORY
 leave

// Apply per-channel exposure and blue ambient light. The high byte is
// a material flag, preserved until we have finished gathering bloom.
light:
 get w0,DARK
 cbz w0,9f
 mov w2,#255
 mov w1,#83
 mul w1,w1,w0
 sub w1,w2,w1,lsr #8
 dup v4.8b,w1
 mov w1,#149
 mul w1,w1,w0
 sub w1,w2,w1,lsr #8
 dup v5.8b,w1
 mov w1,#170
 mul w1,w1,w0
 sub w1,w2,w1,lsr #8
 dup v6.8b,w1
 lsr w1,w0,#3
 dup v7.8b,w1
 lsr w1,w0,#5
 dup v16.8b,w1
 mov w1,#256
 sub w1,w1,w0
 cmp w1,w0
 csel w1,w1,w0,lt
 add w1,w0,w1,lsl #4
 lsr w1,w1,#5
 dup v17.8b,w1
 mov x1,x27
 I w2,72000
1:
 ld4 {v0.8b,v1.8b,v2.8b,v3.8b},[x1]
 umull v18.8h,v0.8b,v4.8b
 umull v19.8h,v1.8b,v5.8b
 umull v20.8h,v2.8b,v6.8b
 shrn v18.8b,v18.8h,#8
 shrn v19.8b,v19.8h,#8
 shrn v20.8b,v20.8h,#8
 uqadd v18.8b,v18.8b,v7.8b
 uqadd v19.8b,v19.8b,v16.8b
 uqadd v20.8b,v20.8b,v17.8b
 bif v0.8b,v18.8b,v3.8b
 bif v1.8b,v19.8b,v3.8b
 bif v2.8b,v20.8b,v3.8b
 st4 {v0.8b,v1.8b,v2.8b,v3.8b},[x1],#32
 subs w2,w2,#1
 b.gt 1b
 cmp w0,#64
 b.lt 9f
 mov w1,#12
2:
 mov w2,#12
 mov w3,#960
 mul w3,w3,w1
 add x3,x27,x3,lsl #2
3:
 ldr w4,[x3,w2,uxtw #2]
 lsr w5,w4,#24
 cmp w5,#255
 b.ne 7f
 // Thin saturated regions into a sparse set of emitters.
 add x5,x3,x2,lsl #2
 ldr w6,[x5,#-8]
 ldr w7,[x5,#8]
 and w6,w6,w7
 tbnz w6,#31,7f
 and w4,w4,#0xffffff
 fmov s0,w4
 uxtl v0.8h,v0.8b
 ushr v0.4h,v0.4h,#4
 mov w6,#-10
4:
 mov w7,#3840
 smaddl x7,w7,w6,x5
 mov w8,#-10
 mul w9,w6,w6
5:
 madd w10,w8,w8,w9
 mov w11,#100
 subs w10,w11,w10
 b.le 6f
 mul w10,w10,w0
 lsr w10,w10,#7
 dup v1.4h,w10
 mul v1.4h,v1.4h,v0.4h
 shrn v1.8b,v1.8h,#8
 ldr s2,[x7,w8,sxtw #2]
 uqadd v2.8b,v2.8b,v1.8b
 str s2,[x7,w8,sxtw #2]
6:
 add w8,w8,#1
 cmp w8,#10
 b.le 5b
 add w6,w6,#1
 cmp w6,#10
 b.le 4b
7:
 add w2,w2,#2
 cmp w2,#948
 b.lt 3b
 add w1,w1,#2
 cmp w1,#588
 b.lt 2b
9: ret
