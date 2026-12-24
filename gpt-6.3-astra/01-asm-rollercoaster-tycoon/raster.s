.include "shared.s"
.zerofill __DATA,__bss,_pixels,2304000,6
.globl _pixels
.text
.p2align 2
// Rectangles use exclusive right and bottom edges.
.globl rect
rect:
 add w2,w2,w0
 add w3,w3,w1
 mov w5,#W
 mov w6,#H
 cmp w0,#0
 csel w0,w0,wzr,gt
 cmp w1,#0
 csel w1,w1,wzr,gt
 cmp w2,w5
 csel w2,w2,w5,lt
 cmp w3,w6
 csel w3,w3,w6,lt
 subs w2,w2,w0
 b.le 9f
 subs w3,w3,w1
 b.le 9f
 madd w6,w1,w5,w0
 add x6,x27,x6,lsl #2
 dup v0.4s,w4
1:
 mov w7,w2
 mov x8,x6
 cmp w7,#8
 b.lt 3f
2:
 stp q0,q0,[x8],#32
 sub w7,w7,#8
 cmp w7,#8
 b.ge 2b
 cbz w7,5f
3:
 str w4,[x8],#4
 subs w7,w7,#1
 b.gt 3b
5:
 add x6,x6,#3840
 subs w3,w3,#1
 b.gt 1b
9: ret

// Symmetric integer Bresenham, clipped per sample.
.globl line
line:
 subs w5,w2,w0
 cneg w5,w5,lt
 mov w6,#1
 cneg w7,w6,lt
 subs w8,w3,w1
 cneg w9,w6,lt
 cneg w8,w8,gt
 add w10,w5,w8
 mov w11,#W
1:
 cmp w0,#W
 b.hs 2f
 cmp w1,#H
 b.hs 2f
 madd w12,w1,w11,w0
 str w4,[x27,x12,lsl #2]
2:
 cmp w0,w2
 ccmp w1,w3,#0,eq
 b.eq 3f
 lsl w12,w10,#1
 cmp w12,w8
 b.lt 4f
 add w10,w10,w8
 add w0,w0,w7
4:
 cmp w12,w5
 b.gt 1b
 add w10,w10,w5
 add w1,w1,w9
 b 1b
3: ret

// Scanline ellipse, no floating point rounding dependency.
.globl ellipse
ellipse:
 save
 mov w19,w0
 mov w20,w1
 mov w21,w2
 mov w22,w2
 mov w23,w4
 mul w24,w21,w21
 mul w25,w3,w3
 mul w24,w24,w25
 mov w26,#0
1:
 mul w6,w26,w26
 msub w6,w6,w21,wzr
 madd w6,w6,w21,w24
2:
 mul w7,w22,w22
 mul w7,w7,w25
 cmp w7,w6
 b.le 3f
 sub w22,w22,#1
 b 2b
3:
 sub w0,w19,w22
 sub w1,w20,w26
 lsl w2,w22,#1
 add w2,w2,#1
 mov w3,#1
 mov w4,w23
 bl rect
 cbz w26,4f
 sub w0,w19,w22
 add w1,w20,w26
 lsl w2,w22,#1
 add w2,w2,#1
 mov w3,#1
 mov w4,w23
 bl rect
4:
 add w26,w26,#1
 // Compare against the actual radius, not its square.
 mul w6,w26,w26
 cmp w6,w25
 b.le 1b
 restore

// (x,y) centre, 48x24 diamond, w4 ink.
.globl tile
tile:
 save
 mov w19,w0
 mov w20,w1
 mov w21,w4
 mov w22,#-12
1:
 cmp w22,#0
 csinv w6,w22,w22,ge
 mov w7,#23
 sub w6,w7,w6,lsl #1
 sub w0,w19,w6
 add w1,w20,w22
 lsl w2,w6,#1
 mov w3,#1
 mov w4,w21
 bl rect
 add w22,w22,#1
 cmp w22,#12
 b.lt 1b
 restore
