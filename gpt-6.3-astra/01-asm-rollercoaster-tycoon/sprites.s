.include "shared.s"
.const
shirts: .long 0xfff24844,0xff304ec5,0xffffdb3e,0xffb34cce,0xff12cacf,0xfff58d25,0xff5aa931,0xfff695bf
skin: .long 0xffffc379,0xffd99062,0xffffd296,0xffb06a4a
.text
.p2align 2
.globl cast_guests
cast_guests:
 save
 adrL x21,guests
 mov w22,#0
1:
 ldr w23,[x21,#12]
 cmp w23,#6
 b.eq 6f
 cmp w23,#3
 b.eq 6f
 cmp w23,#4
 b.lo 11f
 ldr w6,[x21,#16]
 cmp w6,#180
 b.hi 6f
11:
 cmp w23,#2
 b.ne 3f
 ldr w0,[x21,#24]
 bl lineup
 b 4f
3:
 ldp w0,w1,[x21]
 mov w2,#24
 udiv w3,w0,w2
 msub w4,w3,w2,w0
 project w19,w20,w4,w3
 ground w20,w4,w3
 udiv w3,w1,w2
 msub w4,w3,w2,w1
 project w5,w6,w4,w3
 ground w6,w4,w3
 ldr w7,[x21,#8]
 sub w5,w5,w19
 sub w6,w6,w20
 mul w5,w5,w7
 mul w6,w6,w7
 add w19,w19,w5,asr #8
 add w20,w20,w6,asr #8
 and w7,w22,#7
 add w19,w19,w7
 sub w19,w19,#3
 and w6,w22,#3
 add w20,w20,w6
 sub w20,w20,#2
4:
 add w0,w20,#6
 mov w1,w19
 mov w2,w20
 mov w3,#1
 mov w4,w22
 bl queue
6:
 add x21,x21,#32
 add w22,w22,#1
 cmp w22,#(PEOPLE+2)
 b.lo 1b
 restore

.globl visitor
visitor:
 save
 mov w21,w1
 adrL x6,guests
 add x22,x6,x21,lsl #5
 adrL x7,shirts
 and w8,w21,#7
 ldr w23,[x7,x8,lsl #2]
 adrL x7,skin
 ubfx w8,w21,#1,#2
 ldr w24,[x7,x8,lsl #2]
 box -3,0,8,2,0x866448
 ldr w6,[x22,#8]
 tbz w6,#5,1f
 box -3,-3,2,3,0x27374b
 box 1,-3,2,4,0x32324a
 sub w20,w20,#1
 b 2f
1:
 box -2,-3,2,4,0x27374b
 box 1,-3,2,3,0x32324a
2:
 box -3,-9,7,6,0x353040
 stripe -2,-9,5,5,w23
 stripe -3,-8,7,2,w23
 stripe -3,-6,1,2,w24
 stripe 3,-6,1,2,w24
 box -3,-14,6,5,0x503034
 stripe -2,-13,5,4,w24
 box 1,-12,1,1,0x3a3139
 tbz w21,#1,3f
 box -3,-15,6,3,0x593332
 box -3,-13,2,2,0x5b382d
 b 4f
3:
 stripe -3,-15,6,2,w23
 stripe 1,-14,4,1,w23
4:
 cmp w21,#PEOPLE
 b.lo 40f
 box -3,-10,7,6,0x184697
 box -2,-10,5,5,0x2181e4
 box -3,-15,7,3,0x144c9c
 box -2,-15,6,1,0x61c1ff
 box 3,-13,3,1,0x163766
 box -1,-8,3,2,0xffdf5c
 ldr w6,[x28,#TICK]
 add w6,w6,w21,lsl #4
 tbnz w6,#4,41f
 wire 0,-11,7,0,0x743d2a
 wire 1,-11,8,0,0xffdb80
 box 6,-2,6,3,0xb66b35
 box 7,-2,4,2,0xf7c86a
 b 9f
41:
 wire 3,-10,3,0,0x723f35
 box 2,-2,6,3,0x934928
 box 2,-3,6,2,0xffc769
 box 10,-1,2,1,0xf7e3ae
 box 8,-3,1,1,0xfffaee
 b 9f
40:
 ldr w6,[x22,#12]
 cmp w6,#4
 b.lo 5f
 ldr w7,[x22,#16]
 cbz w7,9f
 mov w25,w6
 box -5,-28,11,10,0x364151
 box -4,-27,9,8,0xfff1a2
 box -1,-19,2,2,0xfff1a2
 cmp w25,#5
 b.eq 6f
 box -2,-25,1,2,0x883c35
 box 2,-25,1,2,0x883c35
 box -1,-21,3,1,0x883c35
 box -2,-22,1,1,0x883c35
 box 2,-22,1,1,0x883c35
 b 9f
6:
 box -4,-27,9,8,0xa1e463
 wire -2,-26,2,-21,0x324437
 wire 2,-26,-2,-21,0x324437
 b 9f
5:
 adrL x6,held
 ldrb w7,[x6,x21]
 cbz w7,9f
 wire 3,-6,8,-24,0xf9edb5
 oval 8,-26,4,6,0x932f52
 oval 8,-27,4,5,0xff4657
 box 6,-30,2,2,0xffb29e
9: restore

// Queue rail and guests use exactly the same rotated fractional positions.
.globl lineup
lineup:
 ldp w6,w7,[x28,#SX]
 add w7,w7,#1
 project w19,w20,w6,w7
 add w6,w6,#1
 project w8,w9,w6,w7
 sub w8,w8,w19
 sub w9,w9,w20
 asr w8,w8,#2
 asr w9,w9,#2
 madd w19,w8,w0,w19
 madd w20,w9,w0,w20
 ret

.globl release_balloons
release_balloons:
 save
 ldr w21,[x28,#RELEASE]
 cbz w21,9f
 ldr w22,[x28,#PARTY]
 mov w6,#245
 sub w21,w6,w21
 ldp w6,w7,[x28,#SX]
 sub w6,w6,#1
 sub w7,w7,#1
 project w23,w24,w6,w7
 mov w25,#0
1:
 cmp w25,w22
 b.hs 9f
 mov w6,#17
 madd w19,w25,w6,w23
 sub w19,w19,#19
 add w19,w19,w21,asr #3
 sub w20,w24,#31
 sub w20,w20,w21,asr #1
 mov w6,#4
 sub w6,w6,w25
 mul w6,w6,w21
 sub w20,w20,w6,asr #4
 add w6,w21,w25,lsl #4
 ubfx w6,w6,#2,#5
 cmp w6,#16
 mov w7,#31
 sub w7,w7,w6
 csel w6,w6,w7,lt
 add w19,w19,w6,lsr #1
 wire 0,5,2,16,0xfff6cd
 wire 2,16,0,21,0xfff6cd
 oval 0,0,6,8,0x672e48
 cbnz w25,2f
 oval 0,-1,5,7,0xfa3653
 b 4f
2:
 cmp w25,#1
 b.ne 3f
 oval 0,-1,5,7,0xffbe19
 b 4f
3:
 oval 0,-1,5,7,0x2dd3df
4:
 box -3,-6,3,3,0xffecbd
 box -1,7,3,2,0xb44655
 add w25,w25,#1
 b 1b
9: restore
