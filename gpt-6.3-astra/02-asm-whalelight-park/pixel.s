// Projection in camera basis. The flat sea is at h=-19.
// Screen X=u+cx, Y=v/2+cy-h. Each row of a horizontal surface
// advances by two depth units. At equal depth the later paint wins.
.macro project a,b,c
 get w8,TURN
 tbz w8,#0,81f
 mov w9,\a
 neg \a,\b
 mov \b,w9
81:
 tbz w8,#1,82f
 neg \a,\a
 neg \b,\b
82:
 get w8,CX
 add \a,\a,w8
 get w8,CY
 sub w8,w8,\c
 add \c,\b,#8192
 add \b,w8,\b,asr #1
.endm
projectPoint:
 project w0,w1,w2
 ret
// flat HUD/world rectangular stamp
stamp:
 mov w6,#0
 b rasterShape
// vertical ellipse (billboard)
oval:
 mov w6,#1
 b rasterShape
// horizontal circle, or ellipse in camera coordinates
deck:
 mov w6,#2
rasterShape:
 add w7,w0,w3
 tbnz w7,#31,90f
 sub w7,w0,w3
 cmp w7,#960
 b.ge 90f
 sub w7,w1,w4
 cmp w7,#600
 b.ge 90f
 cmp w7,#0
 csel w7,w7,wzr,ge
 add w8,w1,w4
 cmp w8,w7
 b.lt 90f
 mov w9,#599
 cmp w8,w9
 csel w8,w8,w9,lt
 mov w9,#960
 mul w9,w9,w7
 add x10,x27,w9,uxtw #2
 A x11,zmap
 add x11,x11,w9,uxtw #2
 // Half pixel bias keeps one-pixel caps round.
 scvtf s0,w4
 fmov s1,#0.5
 fadd s0,s0,s1
 scvtf s2,w3
 fadd s2,s2,s1
 fdiv s2,s2,s0
 fmul s0,s0,s0
1:
 sub w12,w7,w1
 mov w13,w3
 cbz w6,2f
 scvtf s3,w12
 fmsub s3,s3,s3,s0
 fsqrt s3,s3
 fmul s3,s3,s2
 fcvtzs w13,s3
2:
 sub w14,w0,w13
 cmp w14,#0
 csel w14,w14,wzr,ge
 add w13,w0,w13
 mov w9,#959
 cmp w13,w9
 csel w13,w13,w9,lt
 cmp w14,w13
 b.gt 5f
 add w12,w2,w12,lsl #1
 cmp w6,#2
 csel w12,w12,w2,eq
3:
 ldr w9,[x11,w14,uxtw #2]
 cmp w9,w12
 b.gt 4f
 str w12,[x11,w14,uxtw #2]
 str w5,[x10,w14,uxtw #2]
4:
 add w14,w14,#1
 cmp w14,w13
 b.le 3b
5:
 add x10,x10,#3840
 add x11,x11,#3840
 add w7,w7,#1
 cmp w7,w8
 b.le 1b
90: ret

// A world-space segment, or two already projected endpoints.
// Integer DDA carries camera depth even on lines nearly parallel to view.
wire:
 project w0,w1,w2
 project w3,w4,w5
stroke:
 sub w3,w3,w0
 sub w4,w4,w1
 sub w5,w5,w2
 cmp w3,#0
 cneg w8,w3,lt
 cmp w4,#0
 cneg w9,w4,lt
 cmp w8,w9
 csel w8,w8,w9,gt
 cbnz w8,1f
 cmp w5,#0
 add w9,w2,w5
 csel w2,w9,w2,gt
 mov w8,#1
1:
 lsl w3,w3,#16
 lsl w4,w4,#16
 lsl w5,w5,#16
 sdiv w3,w3,w8
 sdiv w4,w4,w8
 sdiv w5,w5,w8
 lsl w0,w0,#16
 lsl w1,w1,#16
 lsl w2,w2,#16
 add w0,w0,#8,lsl #12
 add w1,w1,#8,lsl #12
 add w2,w2,#8,lsl #12
 A x9,zmap
2:
 asr w10,w0,#16
 asr w11,w1,#16
 asr w12,w2,#16
 sub w13,w10,w7
 add w10,w10,w7
 sub w14,w11,w7
 add w11,w11,w7
3:
 cmp w14,#600
 b.hs 7f
 mov w15,#960
 mul w15,w14,w15
 mov w16,w13
4:
 cmp w16,#960
 b.hs 6f
 add w17,w15,w16
 ldr w12,[x9,w17,uxtw #2]
 cmp w12,w2,asr #16
 b.gt 6f
 asr w12,w2,#16
 str w12,[x9,w17,uxtw #2]
 str w6,[x27,w17,uxtw #2]
6:
 add w16,w16,#1
 cmp w16,w10
 b.le 4b
7:
 add w14,w14,#1
 cmp w14,w11
 b.le 3b
 add w0,w0,w3
 add w1,w1,w4
 add w2,w2,w5
 subs w8,w8,#1
 b.ge 2b
 ret
// Common sprite helpers use projected center w19/w20/w21.
.macro local dx,dy,bias=0
 add w0,w19,#\dx
 add w1,w20,#\dy
 add w2,w21,#\bias
.endm
.macro O dx,dy,rx,ry,c,bias=0
 local \dx,\dy,\bias
 mov w3,#\rx
 mov w4,#\ry
 I w5,\c
 bl oval
.endm
.macro R dx,dy,rx,ry,c,bias=0
 local \dx,\dy,\bias
 mov w3,#\rx
 mov w4,#\ry
 I w5,\c
 bl stamp
.endm
.macro L x,y,xend,yend,c,size=0,bias=0
 local \x,\y,\bias
 add w3,w19,#\xend
 add w4,w20,#\yend
 mov w5,w2
 I w6,\c
 mov w7,#\size
 bl stroke
.endm
.macro anchor
 project w0,w1,w2
 mov w19,w0
 mov w20,w1
 mov w21,w2
.endm
// circular floor centered at world x19,y20
.macro D h,r,c
 mov w0,w19
 mov w1,w20
 mov w2,#\h
 project w0,w1,w2
 mov w3,#\r
 mov w4,#((\r)/2)
 I w5,\c
 bl deck
.endm
.macro pole dx,dy,z,top,c,width=0
 add w0,w19,#\dx
 add w1,w20,#\dy
 mov w2,#\z
 mov w3,w0
 mov w4,w1
 mov w5,#\top
 I w6,\c
 mov w7,#\width
 bl wire
.endm
