// Optional offline preparation of the score. Feed 46s of mono s16le
// at 22050 Hz on stdin. Emits .short spectral parameters to stdout.
.include "base.s"
.include "basis.s"
.zerofill __DATA,__bss,source,2031616,6
.const
header: .asciz ".short %d"
element: .asciz ",%d"
.text
.p2align 2
.globl _main
_main:
 enter
 bl makeBasis
 A x19,source
 add x20,x19,#512
 I w21,2028600
7:
 mov w0,#0
 mov x1,x20
 mov w2,w21
 bl _read
 cmp x0,#0
 b.le 6f
 add x20,x20,x0
 subs w21,w21,w0
 b.ne 7b
 sub sp,sp,#16
 mov w20,#3964
1:
 mov w21,#0
2:
 A x22,basis
 add x22,x22,x21,lsl #2
 mov x23,x19
 mov w24,#512
 fmov s2,wzr
3:
 ldrsh w0,[x23],#2
 scvtf s0,w0
 ldr s1,[x22]
 add x22,x22,#896
 fmadd s2,s0,s1,s2
 subs w24,w24,#1
 b.ne 3b
 mov w0,#128
 scvtf s1,w0
 fdiv s2,s2,s1
 fcvtns w0,s2
 str x0,[sp]
 A x0,header
 A x1,element
 tst w21,#31
 csel x0,x0,x1,eq
 bl _printf
 add w21,w21,#1
 tst w21,#31
 b.ne 4f
 mov w0,#10
 bl _putchar
4:
 cmp w21,#224
 b.lt 2b
 add x19,x19,#512
 subs w20,w20,#1
 b.ne 1b
 add sp,sp,#16
 mov w0,#0
 leave
6: mov w0,#1
 leave
